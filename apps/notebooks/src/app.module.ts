import { Module } from "@nestjs/common";
import { APP_PIPE } from "@nestjs/core";
import { ZodValidationPipe } from "nestjs-zod";

import { AttachmentsModule } from "./attachments/attachments.module";
import { ExportModule } from "./export/export.module";
import { NotebooksModule } from "./notebooks/notebooks.module";
import { PagesModule } from "./pages/pages.module";

@Module({
  imports: [NotebooksModule, PagesModule, AttachmentsModule, ExportModule],
  providers: [{ provide: APP_PIPE, useClass: ZodValidationPipe }],
})
export class AppModule {}
