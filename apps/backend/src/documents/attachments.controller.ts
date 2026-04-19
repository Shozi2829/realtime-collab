import {
  BadRequestException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import type { Response } from 'express';
import { createReadStream } from 'fs';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { extname, join, resolve } from 'path';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionsService } from './permissions.service';

const UPLOAD_DIR = resolve(process.cwd(), 'uploads');
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

@Controller()
@UseGuards(JwtAuthGuard)
export class AttachmentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionsService,
  ) {}

  @Get('documents/:id/attachments')
  async list(
    @Param('id') id: string,
    @CurrentUser() user: { sub: string },
  ) {
    await this.perms.requireRead(id, user.sub);
    const rows = await this.prisma.attachment.findMany({
      where: { documentId: id },
      orderBy: { createdAt: 'desc' },
      include: { uploader: { select: { id: true, name: true } } },
    });
    return rows.map((a) => ({
      id: a.id,
      filename: a.filename,
      mimeType: a.mimeType,
      size: a.size,
      createdAt: a.createdAt,
      uploaderName: a.uploader?.name ?? null,
    }));
  }

  @Post('documents/:id/attachments')
  @HttpCode(201)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE } }))
  async upload(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: { sub: string },
  ) {
    await this.perms.requireWrite(id, user.sub);
    if (!file) throw new BadRequestException('file is required');

    await mkdir(UPLOAD_DIR, { recursive: true });
    const ext = (extname(file.originalname) || '').slice(0, 16);
    const storageName = `${randomUUID()}${ext}`;
    const storagePath = join(UPLOAD_DIR, storageName);
    await writeFile(storagePath, file.buffer);

    const row = await this.prisma.attachment.create({
      data: {
        documentId: id,
        filename: file.originalname.slice(0, 200),
        mimeType: file.mimetype || 'application/octet-stream',
        size: file.size,
        storagePath: storageName,
        uploaderId: user.sub,
      },
      include: { uploader: { select: { id: true, name: true } } },
    });

    return {
      id: row.id,
      filename: row.filename,
      mimeType: row.mimeType,
      size: row.size,
      createdAt: row.createdAt,
      uploaderName: row.uploader?.name ?? null,
    };
  }

  @Get('attachments/:attachmentId/download')
  async download(
    @Param('attachmentId') attachmentId: string,
    @CurrentUser() user: { sub: string },
    @Res() res: Response,
  ) {
    const att = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
    });
    if (!att) throw new NotFoundException();
    await this.perms.requireRead(att.documentId, user.sub);

    const abs = join(UPLOAD_DIR, att.storagePath);
    res.setHeader('Content-Type', att.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(att.filename)}"`,
    );
    res.setHeader('Content-Length', String(att.size));
    createReadStream(abs).pipe(res);
  }

  @Delete('attachments/:attachmentId')
  @HttpCode(204)
  async remove(
    @Param('attachmentId') attachmentId: string,
    @CurrentUser() user: { sub: string },
  ) {
    const att = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
    });
    if (!att) throw new NotFoundException();
    const role = await this.perms.requireRead(att.documentId, user.sub);
    if (att.uploaderId !== user.sub && role !== 'OWNER') {
      throw new ForbiddenException('only uploader or owner can delete');
    }
    await this.prisma.attachment.delete({ where: { id: attachmentId } });
    try {
      await unlink(join(UPLOAD_DIR, att.storagePath));
    } catch {
      // ignore — file might already be gone
    }
  }
}
