export const SocketEvents = {
  Ping: 'ping',
  JoinDocument: 'join-document',
  LeaveDocument: 'leave-document',
  YjsUpdate: 'yjs-update',
  AwarenessUpdate: 'awareness-update',
} as const;

export type DocRole = 'OWNER' | 'EDITOR' | 'VIEWER';

export interface PingPayload {
  sentAt: number;
}

export interface PongPayload {
  sentAt: number;
  receivedAt: number;
}

export interface JoinDocumentPayload {
  docId: string;
}

export interface JoinDocumentAck {
  docId: string;
  /** base64-encoded Y.encodeStateAsUpdate(doc) */
  state: string;
  role: DocRole;
}

export interface JoinDocumentError {
  error: string;
}

export interface YjsUpdatePayload {
  docId: string;
  update: string;
}

export interface AwarenessUpdatePayload {
  docId: string;
  update: string;
}
