import { Module } from '@nestjs/common';
import { YjsService } from '../yjs/yjs.service';
import { AttachmentsController } from './attachments.controller';
import { CommentsController } from './comments.controller';
import { DocumentsController } from './documents.controller';
import { PermissionsService } from './permissions.service';
import { VersionsController } from './versions.controller';

@Module({
  controllers: [
    DocumentsController,
    VersionsController,
    CommentsController,
    AttachmentsController,
  ],
  providers: [PermissionsService, YjsService],
  exports: [PermissionsService, YjsService],
})
export class DocumentsModule {}
