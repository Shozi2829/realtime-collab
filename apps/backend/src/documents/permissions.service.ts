import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type Role = 'OWNER' | 'EDITOR' | 'VIEWER';

@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  async roleFor(docId: string, userId: string): Promise<Role | null> {
    const doc = await this.prisma.document.findUnique({
      where: { id: docId },
      select: { ownerId: true },
    });
    if (!doc) return null;
    if (doc.ownerId === userId) return 'OWNER';
    const perm = await this.prisma.documentPermission.findUnique({
      where: { documentId_userId: { documentId: docId, userId } },
    });
    return (perm?.role as Role | undefined) ?? null;
  }

  async requireRead(docId: string, userId: string): Promise<Role> {
    const role = await this.roleFor(docId, userId);
    if (!role) {
      const exists = await this.prisma.document.count({ where: { id: docId } });
      if (!exists) throw new NotFoundException();
      throw new ForbiddenException('no access to this document');
    }
    return role;
  }

  async requireWrite(docId: string, userId: string): Promise<Role> {
    const role = await this.requireRead(docId, userId);
    if (role === 'VIEWER') {
      throw new ForbiddenException('read-only access');
    }
    return role;
  }

  async requireOwner(docId: string, userId: string): Promise<'OWNER'> {
    const role = await this.requireRead(docId, userId);
    if (role !== 'OWNER') {
      throw new ForbiddenException('only the owner can do that');
    }
    return role;
  }
}
