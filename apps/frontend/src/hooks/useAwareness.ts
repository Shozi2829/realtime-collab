import { useEffect, useState } from 'react';
import { SocketEvents, type AwarenessUpdatePayload } from 'shared';
import type { Socket } from 'socket.io-client';
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness';
import type * as Y from 'yjs';
import { base64ToBytes, bytesToBase64 } from '../lib/base64';

export interface PresenceUser {
  id: string;
  name: string;
  color: string;
  typing?: boolean;
}

export interface PresenceEntry {
  clientId: number;
  user: PresenceUser;
}

function colorForUser(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue} 70% 50%)`;
}

export function useAwareness(
  doc: Y.Doc | null,
  socket: Socket | null,
  docId: string | undefined,
  me: { id: string; name: string } | null,
) {
  const [awareness, setAwareness] = useState<Awareness | null>(null);
  const [peers, setPeers] = useState<PresenceEntry[]>([]);

  useEffect(() => {
    if (!doc || !socket || !docId || !me) return;

    const a = new Awareness(doc);
    setAwareness(a);
    a.setLocalState({
      user: { id: me.id, name: me.name, color: colorForUser(me.id) },
    });

    const onLocalAwareness = (_changes: unknown, origin: unknown) => {
      if (origin === 'remote') return;
      const clients = Array.from(a.getStates().keys());
      const update = encodeAwarenessUpdate(a, clients);
      socket.emit(SocketEvents.AwarenessUpdate, {
        docId,
        update: bytesToBase64(update),
      });
    };

    const onRemoteAwareness = ({ docId: incomingId, update }: AwarenessUpdatePayload) => {
      if (incomingId !== docId) return;
      applyAwarenessUpdate(a, base64ToBytes(update), 'remote');
    };

    const refreshPeers = () => {
      const entries: PresenceEntry[] = [];
      a.getStates().forEach((state, clientId) => {
        if (clientId === doc.clientID) return;
        const user = (state as { user?: PresenceUser }).user;
        if (user) {
          entries.push({
            clientId,
            user: { ...user, typing: (state as { typing?: boolean }).typing },
          });
        }
      });
      setPeers(entries);
    };

    a.on('update', onLocalAwareness);
    a.on('change', refreshPeers);
    socket.on(SocketEvents.AwarenessUpdate, onRemoteAwareness);
    refreshPeers();

    return () => {
      a.off('update', onLocalAwareness);
      a.off('change', refreshPeers);
      socket.off(SocketEvents.AwarenessUpdate, onRemoteAwareness);
      removeAwarenessStates(a, [doc.clientID], 'local');
      a.destroy();
      setAwareness(null);
      setPeers([]);
    };
  }, [doc, socket, docId, me?.id, me?.name]);

  return { awareness, peers };
}
