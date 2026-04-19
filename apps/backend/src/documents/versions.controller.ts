import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import * as Y from 'yjs';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { YjsService } from '../yjs/yjs.service';
import { PermissionsService } from './permissions.service';

@Controller('documents/:id/versions')
@UseGuards(JwtAuthGuard)
export class VersionsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionsService,
    private readonly yjs: YjsService,
  ) {}

  @Get()
  async list(@Param('id') id: string, @CurrentUser() user: { sub: string }) {
    await this.perms.requireRead(id, user.sub);
    const rows = await this.prisma.documentVersion.findMany({
      where: { documentId: id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        label: true,
        createdAt: true,
        author: { select: { id: true, name: true } },
      },
    });
    return rows.map((v) => ({
      id: v.id,
      label: v.label,
      createdAt: v.createdAt,
      authorName: v.author?.name ?? null,
    }));
  }

  @Post()
  @HttpCode(201)
  async save(
    @Param('id') id: string,
    @Body() body: { label?: string },
    @CurrentUser() user: { sub: string },
  ) {
    await this.perms.requireWrite(id, user.sub);
    const doc = await this.yjs.getDoc(id);
    const snapshot = Buffer.from(Y.encodeStateAsUpdate(doc));
    const version = await this.prisma.documentVersion.create({
      data: {
        documentId: id,
        snapshot,
        label: body?.label?.slice(0, 120) || null,
        authorId: user.sub,
      },
      select: { id: true, label: true, createdAt: true },
    });
    return version;
  }

  @Post(':versionId/restore')
  async restore(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @CurrentUser() user: { sub: string },
  ) {
    await this.perms.requireWrite(id, user.sub);
    const version = await this.prisma.documentVersion.findFirst({
      where: { id: versionId, documentId: id },
    });
    if (!version) return { ok: false };
    await this.yjs.replaceWithSnapshot(id, new Uint8Array(version.snapshot));
    return { ok: true };
  }
}
