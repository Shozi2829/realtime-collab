import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

let shared: Socket | null = null;
let sharedToken: string | null = null;

function getSocket(url: string, token: string | null): Socket {
  if (shared && sharedToken === token) return shared;
  if (shared) shared.disconnect();
  shared = io(url, { transports: ['websocket'], auth: { token } });
  sharedToken = token;
  return shared;
}

export function useSocket(url: string, token: string | null) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!token) {
      socketRef.current = null;
      setStatus('disconnected');
      return;
    }
    const socket = getSocket(url, token);
    socketRef.current = socket;
    setStatus(socket.connected ? 'connected' : 'connecting');

    const onConnect = () => setStatus('connected');
    const onDisconnect = () => setStatus('disconnected');
    const onError = () => setStatus('disconnected');

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onError);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onError);
    };
  }, [url, token]);

  return { socket: socketRef, status };
}
