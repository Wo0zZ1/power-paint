import { Module } from "@nestjs/common";

import { AttachmentsModule } from "../attachments/attachments.module";
import { CollabClient } from "../clients/collab.client";
import { NotebooksModule } from "../notebooks/notebooks.module";
import { PagesModule } from "../pages/pages.module";
import { ExportController } from "./export.controller";
import { ExportService } from "./export.service";
import { PdfRenderer } from "./pdf.renderer";

@Module({
  imports: [PagesModule, NotebooksModule, AttachmentsModule],
  controllers: [ExportController],
  providers: [ExportService, PdfRenderer, CollabClient],
})
export class ExportModule {}
