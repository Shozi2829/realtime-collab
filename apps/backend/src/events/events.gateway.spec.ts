import { Test, TestingModule } from '@nestjs/testing';
import type { Socket } from 'socket.io';
import * as Y from 'yjs';
import { AuthService } from '../auth/auth.service';
import { PermissionsService } from '../documents/permissions.service';
import { YjsService } from '../yjs/yjs.service';
import { EventsGateway } from './events.gateway';

describe('EventsGateway', () => {
  let gateway: EventsGateway;
  let yjs: jest.Mocked<YjsService>;

  beforeEach(async () => {
    const docs = new Map<string, Y.Doc>();
    const fakeYjs: Partial<YjsService> = {
      async getDoc(docId: string) {
        if (!docs.has(docId)) docs.set(docId, new Y.Doc());
        return docs.get(docId)!;
      },
      async encodeState(docId: string) {
        if (!docs.has(docId)) docs.set(docId, new Y.Doc());
        return Y.encodeStateAsUpdate(docs.get(docId)!);
      },
      async applyUpdate(docId: string, update: Uint8Array) {
        if (!docs.has(docId)) docs.set(docId, new Y.Doc());
        Y.applyUpdate(docs.get(docId)!, update);
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsGateway,
        { provide: YjsService, useValue: fakeYjs },
        { provide: AuthService, useValue: { verifyToken: jest.fn() } },
        {
          provide: PermissionsService,
          useValue: {
            roleFor: jest.fn().mockResolvedValue('OWNER'),
          },
        },
      ],
    }).compile();
    gateway = module.get(EventsGateway);
    yjs = module.get(YjsService) as jest.Mocked<YjsService>;
  });

  it('pong echoes the ping timestamp', () => {
    const pong = gateway.handlePing({ sentAt: 1234 }, { id: 'x' } as Socket);
    expect(pong.sentAt).toBe(1234);
  });

  it('join-document returns base64-encoded doc state for authorized user', async () => {
    const doc = await yjs.getDoc('doc-1');
    doc.getText('content').insert(0, 'hello');

    const fakeSocket = {
      id: 's1',
      join: jest.fn(),
      data: { userId: 'u1' },
    } as unknown as Socket;
    const ack = await gateway.handleJoin({ docId: 'doc-1' }, fakeSocket);

    if ('error' in ack) throw new Error('expected success');
    expect(ack.docId).toBe('doc-1');
    expect(ack.role).toBe('OWNER');
    const stateBytes = new Uint8Array(Buffer.from(ack.state, 'base64'));
    const clientDoc = new Y.Doc();
    Y.applyUpdate(clientDoc, stateBytes);
    expect(clientDoc.getText('content').toString()).toBe('hello');
  });

  it('yjs-update decodes base64, applies to server doc, rebroadcasts', async () => {
    const emit = jest.fn();
    const to = jest.fn(() => ({ emit }));
    const fakeSocket = {
      id: 's1',
      to,
      data: { userId: 'u1' },
    } as unknown as Socket;

    const clientDoc = new Y.Doc();
    clientDoc.getText('content').insert(0, 'hi');
    const update = Buffer.from(Y.encodeStateAsUpdate(clientDoc)).toString(
      'base64',
    );

    await gateway.handleYjsUpdate({ docId: 'doc-2', update }, fakeSocket);

    const serverDoc = await yjs.getDoc('doc-2');
    expect(serverDoc.getText('content').toString()).toBe('hi');
    expect(to).toHaveBeenCalledWith('doc-2');
    expect(emit).toHaveBeenCalledWith('yjs-update', { docId: 'doc-2', update });
  });
});
