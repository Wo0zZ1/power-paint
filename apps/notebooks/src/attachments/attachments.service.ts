import { createHmac, timingSafeEqual } from "node:crypto";

import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AccessRole, attachmentReceiptPayload } from "@power-paint/contracts";
import type { CreateAttachmentData } from "@power-paint/contracts";

import { PagesService } from "../pages/pages.service";

import { AttachmentRepository } from "./attachment.repository";
import { FileStorageService } from "./file-storage.service";

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly repository: AttachmentRepository,
    private readonly pages: PagesService,
    private readonly storage: FileStorageService,
  ) {}

  async create(pageId: string, userId: string, data: CreateAttachmentData) {
    const { accessRole } = await this.pages.getOne(pageId, userId);
    if (!(AccessRole[accessRole] >= AccessRole.EDITOR))
      throw new ForbiddenException();
    const token = process.env.UPLOADTHING_TOKEN;
    const { receipt, ...file } = data;
    if (!token || !receipt || !/^[a-f0-9]{64}$/.test(receipt))
      throw new ForbiddenException("Invalid upload receipt");
    const signature = createHmac("sha256", token)
      .update(attachmentReceiptPayload(pageId, userId, file)).digest();
    if (!timingSafeEqual(signature, Buffer.from(receipt, "hex")))
      throw new ForbiddenException("Invalid upload receipt");
    return this.repository.create(pageId, userId, file);
  }

  async getSignedUrl(pageId: string, attachmentId: string, userId?: string) {
    const attachment = await this.repository.findById(attachmentId);
    if (!attachment?.verified || attachment.pageId !== pageId)
      throw new NotFoundException("Attachment not found");
    await this.pages.getOne(pageId, userId);
    const url = await this.storage.generateSignedUrl(
      attachment.providerFileKey,
    );
    return { url };
  }
}
