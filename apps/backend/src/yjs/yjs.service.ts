import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import * as Y from 'yjs';
import { PrismaService } from '../prisma/prisma.service';

const SAVE_DEBOUNCE_MS = 1000;

@Injectable()
export class YjsService implements OnModuleDestroy {
  private readonly logger = new Logger(YjsService.name);
  private readonly docs = new Map<string, Y.Doc>();
  private readonly saveTimers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly prisma: PrismaService) {}

  async getDoc(docId: string): Promise<Y.Doc> {
    const existing = this.docs.get(docId);
    if (existing) return existing;

    const doc = new Y.Doc();
    const row = await this.prisma.document.findUnique({ where: { id: docId } });
    if (row && row.content.length > 0) {
      Y.applyUpdate(doc, new Uint8Array(row.content));
    }
    this.docs.set(docId, doc);

    doc.on('update', () => this.scheduleSave(docId));
    return doc;
  }

  async encodeState(docId: string): Promise<Uint8Array> {
    const doc = await this.getDoc(docId);
    return Y.encodeStateAsUpdate(doc);
  }

  async applyUpdate(docId: string, update: Uint8Array): Promise<void> {
    const doc = await this.getDoc(docId);
    Y.applyUpdate(doc, update);
  }

  /** Replace the cached doc's state with a snapshot — used when restoring a version. */
  async replaceWithSnapshot(docId: string, snapshot: Uint8Array): Promise<void> {
    this.docs.delete(docId);
    const doc = new Y.Doc();
    if (snapshot.length > 0) Y.applyUpdate(doc, snapshot);
    this.docs.set(docId, doc);
    doc.on('update', () => this.scheduleSave(docId));
    // immediate persist so the new state hits the DB
    await this.persist(docId);
  }

  private scheduleSave(docId: string) {
    const existing = this.saveTimers.get(docId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      void this.persist(docId).catch((err) =>
        this.logger.error(`persist ${docId} failed`, err),
      );
    }, SAVE_DEBOUNCE_MS);
    this.saveTimers.set(docId, timer);
  }

  private async persist(docId: string) {
    const doc = this.docs.get(docId);
    if (!doc) return;
    const snapshot = Buffer.from(Y.encodeStateAsUpdate(doc));
    const rawTitle = doc.getMap('meta').get('title');
    const title =
      typeof rawTitle === 'string' && rawTitle.trim().length > 0
        ? rawTitle.trim().slice(0, 200)
        : 'Untitled document';

    await this.prisma.document.update({
      where: { id: docId },
      data: { content: snapshot, title },
    });
    this.logger.debug(`persisted doc:${docId} (${snapshot.length} bytes)`);
  }

  async onModuleDestroy() {
    for (const [docId, timer] of this.saveTimers) {
      clearTimeout(timer);
      await this.persist(docId).catch((err) =>
        this.logger.error(`flush ${docId} failed`, err),
      );
    }
  }
}
