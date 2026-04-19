import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionsService } from './permissions.service';

@Controller('documents/:id/comments')
@UseGuards(JwtAuthGuard)
export class CommentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionsService,
  ) {}

  @Get()
  async list(@Param('id') id: string, @CurrentUser() user: { sub: string }) {
    await this.perms.requireRead(id, user.sub);
    const comments = await this.prisma.comment.findMany({
      where: { documentId: id },
      orderBy: { createdAt: 'asc' },
      include: { author: { select: { id: true, name: true } } },
    });
    return comments.map((c) => ({
      id: c.id,
      body: c.body,
      createdAt: c.createdAt,
      authorId: c.authorId,
      authorName: c.author?.name ?? null,
    }));
  }

  @Post()
  @HttpCode(201)
  async create(
    @Param('id') id: string,
    @Body() body: { body: string },
    @CurrentUser() user: { sub: string },
  ) {
    await this.perms.requireRead(id, user.sub);
    const text = body?.body?.trim();
    if (!text) throw new BadRequestException('body is required');
    if (text.length > 2000) {
      throw new BadRequestException('comment too long (max 2000)');
    }
    const c = await this.prisma.comment.create({
      data: { documentId: id, authorId: user.sub, body: text },
      include: { author: { select: { id: true, name: true } } },
    });
    return {
      id: c.id,
      body: c.body,
      createdAt: c.createdAt,
      authorId: c.authorId,
      authorName: c.author?.name ?? null,
    };
  }

  @Delete(':commentId')
  @HttpCode(204)
  async remove(
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @CurrentUser() user: { sub: string },
  ) {
    await this.perms.requireRead(id, user.sub);
    const c = await this.prisma.comment.findFirst({
      where: { id: commentId, documentId: id },
    });
    if (!c) throw new NotFoundException();
    const role = await this.perms.roleFor(id, user.sub);
    if (c.authorId !== user.sub && role !== 'OWNER') {
      throw new ForbiddenException('you can only delete your own comments');
    }
    await this.prisma.comment.delete({ where: { id: commentId } });
  }
}
