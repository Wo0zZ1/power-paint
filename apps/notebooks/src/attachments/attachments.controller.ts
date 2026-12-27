import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { createAttachmentSchema } from "@power-paint/contracts";
import { createZodDto } from "nestjs-zod";

import { CurrentUserId, OptionalUserId } from "../currentUserId.decorator";

import { AttachmentsService } from "./attachments.service";

class CreateAttachmentDto extends createZodDto(createAttachmentSchema) {}

@ApiTags("notebook attachments")
@Controller("api/notebook-pages/:pageId/attachments")
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  @Post()
  create(
    @Param("pageId") pageId: string,
    @Body() data: CreateAttachmentDto,
    @CurrentUserId() userId: string,
  ) {
    return this.attachments.create(pageId, userId, data);
  }

  @Get(":attachmentId/url")
  getSignedUrl(
    @Param("pageId") pageId: string,
    @Param("attachmentId") attachmentId: string,
    @OptionalUserId() userId?: string,
  ) {
    return this.attachments.getSignedUrl(pageId, attachmentId, userId);
  }
}
