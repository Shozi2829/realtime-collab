import { useEffect, useState } from 'react';
import {
  SocketEvents,
  type DocRole,
  type JoinDocumentAck,
  type JoinDocumentError,
  type YjsUpdatePayload,
} from 'shared';
import type { Socket } from 'socket.io-client';
import * as Y from 'yjs';
import { base64ToBytes, bytesToBase64 } from '../lib/base64';

type SyncStatus = 'pending' | 'synced';

export function useYDoc(socket: Socket | null, docId: string | undefined) {
  const [doc, setDoc] = useState<Y.Doc | null>(null);
  const [status, setStatus] = useState<SyncStatus>('pending');
  const [role, setRole] = useState<DocRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!socket || !docId) return;

    const nextDoc = new Y.Doc();
    setDoc(nextDoc);
    setStatus('pending');
    setRole(null);
    setError(null);

    const onLocalUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin === 'remote') return;
      socket.emit(SocketEvents.YjsUpdate, {
        docId,
        update: bytesToBase64(update),
      });
    };

    const onRemoteUpdate = ({ docId: incomingId, update }: YjsUpdatePayload) => {
      if (incomingId !== docId) return;
      Y.applyUpdate(nextDoc, base64ToBytes(update), 'remote');
    };

    nextDoc.on('update', onLocalUpdate);
    socket.on(SocketEvents.YjsUpdate, onRemoteUpdate);

    const join = () => {
      socket.emit(
        SocketEvents.JoinDocument,
        { docId },
        (ack: JoinDocumentAck | JoinDocumentError) => {
          if ('error' in ack) {
            setError(ack.error);
            return;
          }
          Y.applyUpdate(nextDoc, base64ToBytes(ack.state), 'remote');
          setRole(ack.role);
          setStatus('synced');
        },
      );
    };

    if (socket.connected) join();
    socket.on('connect', join);

    return () => {
      nextDoc.off('update', onLocalUpdate);
      socket.off(SocketEvents.YjsUpdate, onRemoteUpdate);
      socket.off('connect', join);
      socket.emit(SocketEvents.LeaveDocument, { docId });
      nextDoc.destroy();
    };
  }, [socket, docId]);

  return { doc, status, role, error };
}
