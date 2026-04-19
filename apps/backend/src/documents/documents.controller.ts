import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import HTMLtoDOCX from 'html-to-docx';
import { randomUUID } from 'crypto';
import * as Y from 'yjs';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionsService } from './permissions.service';

interface ExportBody {
  html: string;
  title?: string;
}

interface ShareBody {
  email: string;
  role: 'EDITOR' | 'VIEWER';
}

@Controller('documents')
@UseGuards(JwtAuthGuard)
export class DocumentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionsService,
  ) {}

  @Get()
  async list(@CurrentUser() user: { sub: string }) {
    const owned = await this.prisma.document.findMany({
      where: { ownerId: user.sub },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, title: true, updatedAt: true, createdAt: true },
    });
    const shared = await this.prisma.document.findMany({
      where: {
        permissions: { some: { userId: user.sub } },
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        updatedAt: true,
        createdAt: true,
        owner: { select: { name: true, email: true } },
        permissions: {
          where: { userId: user.sub },
          select: { role: true },
        },
      },
    });
    return {
      owned,
      shared: shared.map((d) => ({
        id: d.id,
        title: d.title,
        updatedAt: d.updatedAt,
        createdAt: d.createdAt,
        ownerName: d.owner?.name ?? null,
        role: d.permissions[0]?.role ?? 'VIEWER',
      })),
    };
  }

  @Post()
  @HttpCode(201)
  async create(@CurrentUser() user: { sub: string }) {
    const initialState = Buffer.from(Y.encodeStateAsUpdate(new Y.Doc()));
    const doc = await this.prisma.document.create({
      data: {
        id: randomUUID(),
        content: initialState,
        ownerId: user.sub,
      },
    });
    return { id: doc.id };
  }

  @Get(':id')
  async get(@Param('id') id: string, @CurrentUser() user: { sub: string }) {
    const role = await this.perms.requireRead(id, user.sub);
    const doc = await this.prisma.document.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        ownerId: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!doc) throw new NotFoundException();
    return { ...doc, role };
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string, @CurrentUser() user: { sub: string }) {
    await this.perms.requireOwner(id, user.sub);
    await this.prisma.document.delete({ where: { id } });
  }

  @Get(':id/permissions')
  async listPermissions(
    @Param('id') id: string,
    @CurrentUser() user: { sub: string },
  ) {
    await this.perms.requireRead(id, user.sub);
    const perms = await this.prisma.documentPermission.findMany({
      where: { documentId: id },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
    return perms.map((p) => ({
      id: p.id,
      userId: p.userId,
      email: p.user.email,
      name: p.user.name,
      role: p.role,
    }));
  }

  @Post(':id/share')
  @HttpCode(200)
  async share(
    @Param('id') id: string,
    @Body() body: ShareBody,
    @CurrentUser() user: { sub: string },
  ) {
    await this.perms.requireOwner(id, user.sub);
    if (!body?.email || !body?.role) {
      throw new BadRequestException('email and role are required');
    }
    if (body.role !== 'EDITOR' && body.role !== 'VIEWER') {
      throw new BadRequestException('role must be EDITOR or VIEWER');
    }
    const invitee = await this.prisma.user.findUnique({
      where: { email: body.email.toLowerCase() },
    });
    if (!invitee) throw new NotFoundException('no user with that email');
    if (invitee.id === user.sub) {
      throw new BadRequestException('you already own this document');
    }
    await this.prisma.documentPermission.upsert({
      where: { documentId_userId: { documentId: id, userId: invitee.id } },
      update: { role: body.role },
      create: { documentId: id, userId: invitee.id, role: body.role },
    });
    return { ok: true };
  }

  @Delete(':id/share/:userId')
  @HttpCode(204)
  async unshare(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentUser() user: { sub: string },
  ) {
    await this.perms.requireOwner(id, user.sub);
    if (userId === user.sub) throw new ForbiddenException();
    await this.prisma.documentPermission.deleteMany({
      where: { documentId: id, userId },
    });
  }

  @Post(':id/export/docx')
  @Header(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  )
  async exportDocx(
    @Param('id') id: string,
    @Body() body: ExportBody,
    @CurrentUser() user: { sub: string },
    @Res() res: Response,
  ) {
    await this.perms.requireRead(id, user.sub);
    if (!body?.html) throw new BadRequestException('html is required');
    const title = (body.title || 'document').trim() || 'document';
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${body.html}</body></html>`;
    const buffer = (await HTMLtoDOCX(html, null, {
      title,
      table: { row: { cantSplit: true } },
    })) as Buffer;
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${slug(title)}.docx"`,
    );
    res.send(buffer);
  }
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slug(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'document'
  );
}
