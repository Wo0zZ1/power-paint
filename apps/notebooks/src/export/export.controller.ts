import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  StreamableFile,
} from "@nestjs/common";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { ApiTags } from "@nestjs/swagger";

import { OptionalUserId } from "../currentUserId.decorator";
import { ExportService } from "./export.service";

function file({ bytes, name }: { bytes: Buffer; name: string }) {
  return new StreamableFile(bytes, {
    type: "application/pdf",
    disposition:
      "attachment; filename=\"notebook.pdf\"; filename*=UTF-8''" +
      encodeURIComponent(name) +
      ".pdf",
    length: bytes.length,
  });
}

class SelectionDto extends createZodDto(
  z.object({ pageIds: z.array(z.uuid()).min(1).max(100) }),
) {}

@ApiTags("notebook PDF")
@Controller("api")
export class ExportController {
  constructor(private readonly exporter: ExportService) {}

  @Get("notebook-pages/:id/export")
  @Header("Cache-Control", "private, no-store")
  async page(@Param("id") id: string, @OptionalUserId() userId?: string) {
    return file(await this.exporter.page(id, userId));
  }

  @Post("notebooks/:id/export")
  @Header("Cache-Control", "private, no-store")
  async selected(
    @Param("id") id: string,
    @Body() body: SelectionDto,
    @OptionalUserId() userId?: string,
  ) {
    return file(await this.exporter.notebook(id, userId, body.pageIds));
  }

  @Get("notebooks/:id/export")
  @Header("Cache-Control", "private, no-store")
  async notebook(@Param("id") id: string, @OptionalUserId() userId?: string) {
    return file(await this.exporter.notebook(id, userId));
  }
}
