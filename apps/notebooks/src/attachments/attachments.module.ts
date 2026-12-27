import { Module } from "@nestjs/common";

import { NotebooksModule } from "../notebooks/notebooks.module";
import { PagesModule } from "../pages/pages.module";

import { AttachmentRepository } from "./attachment.repository";
import { AttachmentsController } from "./attachments.controller";
import { AttachmentsService } from "./attachments.service";
import { FileStorageService } from "./file-storage.service";

@Module({
  imports: [PagesModule, NotebooksModule],
  controllers: [AttachmentsController],
  providers: [AttachmentRepository, AttachmentsService, FileStorageService],
  exports: [AttachmentsService, AttachmentRepository],
})
export class AttachmentsModule {}
