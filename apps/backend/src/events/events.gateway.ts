import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import {
  SocketEvents,
  type AwarenessUpdatePayload,
  type JoinDocumentAck,
  type JoinDocumentPayload,
  type PingPayload,
  type PongPayload,
  type YjsUpdatePayload,
} from 'shared';
import { Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service';
import { PermissionsService } from '../documents/permissions.service';
import { YjsService } from '../yjs/yjs.service';

@WebSocketGateway({
  cors: { origin: 'http://localhost:5173', credentials: true },
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(EventsGateway.name);

  constructor(
    private readonly yjs: YjsService,
    private readonly auth: AuthService,
    private readonly perms: PermissionsService,
  ) {}

  handleConnection(socket: Socket) {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      this.logger.warn(`rejecting unauthenticated socket ${socket.id}`);
      socket.disconnect(true);
      return;
    }
    try {
      const payload = this.auth.verifyToken(token);
      socket.data.userId = payload.sub;
      socket.data.email = payload.email;
      this.logger.log(`connected: ${socket.id} (${payload.email})`);
    } catch {
      this.logger.warn(`invalid token from ${socket.id}`);
      socket.disconnect(true);
    }
  }

  handleDisconnect(socket: Socket) {
    this.logger.log(`disconnected: ${socket.id}`);
  }

  @SubscribeMessage(SocketEvents.Ping)
  handlePing(
    @MessageBody() payload: PingPayload,
    @ConnectedSocket() socket: Socket,
  ): PongPayload {
    return { sentAt: payload.sentAt, receivedAt: Date.now() };
  }

  @SubscribeMessage(SocketEvents.JoinDocument)
  async handleJoin(
    @MessageBody() { docId }: JoinDocumentPayload,
    @ConnectedSocket() socket: Socket,
  ): Promise<JoinDocumentAck | { error: string }> {
    const userId = socket.data.userId as string | undefined;
    if (!userId) return { error: 'unauthenticated' };
    const role = await this.perms.roleFor(docId, userId);
    if (!role) return { error: 'no access to this document' };

    void socket.join(docId);
    socket.data.role = role;
    this.logger.log(`${socket.id} joined doc:${docId} (${role})`);

    const state = await this.yjs.encodeState(docId);
    return { docId, state: Buffer.from(state).toString('base64'), role };
  }

  @SubscribeMessage(SocketEvents.LeaveDocument)
  handleLeave(
    @MessageBody() { docId }: JoinDocumentPayload,
    @ConnectedSocket() socket: Socket,
  ) {
    void socket.leave(docId);
  }

  @SubscribeMessage(SocketEvents.YjsUpdate)
  async handleYjsUpdate(
    @MessageBody() { docId, update }: YjsUpdatePayload,
    @ConnectedSocket() socket: Socket,
  ) {
    // only editors/owners may mutate the doc
    const userId = socket.data.userId as string | undefined;
    if (!userId) return;
    const role = await this.perms.roleFor(docId, userId);
    if (role !== 'OWNER' && role !== 'EDITOR') return;

    try {
      const bytes = new Uint8Array(Buffer.from(update, 'base64'));
      await this.yjs.applyUpdate(docId, bytes);
    } catch (err) {
      this.logger.error(`failed to apply yjs update for ${docId}`, err);
      return;
    }
    socket.to(docId).emit(SocketEvents.YjsUpdate, { docId, update });
  }

  @SubscribeMessage(SocketEvents.AwarenessUpdate)
  handleAwareness(
    @MessageBody() { docId, update }: AwarenessUpdatePayload,
    @ConnectedSocket() socket: Socket,
  ) {
    socket.to(docId).emit(SocketEvents.AwarenessUpdate, { docId, update });
  }
}
