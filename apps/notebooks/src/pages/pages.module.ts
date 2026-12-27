import { NotificationsController } from "./notifications.controller";
import { Module } from "@nestjs/common";
import { DuplicateController } from "./duplicate.controller";

import { CollabClient } from "../clients/collab.client";
import { NotebooksModule } from "../notebooks/notebooks.module";
import { AutomaticVersionsService } from "../versions/automatic-versions.service";
import { PageVersionsRepository } from "../versions/page-versions.repository";
import { VersionsController } from "../versions/versions.controller";
import { VersionsService } from "../versions/versions.service";
import { VersionJobsRepository } from "../versions/version-jobs.repository";

import { InternalNotebookPagesController } from "./internal.controller";
import { BacklinksController } from "./backlinks.controller";
import { NotebookPageRepository } from "./notebook-page.repository";
import { PageSearchController } from "./page-search.controller";
import { RecoveryController } from "./recovery.controller";
import { RecoveryService } from "./recovery.service";
import { NotebookPagesController, PagesController } from "./pages.controller";
import { PagesService } from "./pages.service";

@Module({
  imports: [NotebooksModule],
  controllers: [
    DuplicateController,
    NotificationsController,
    BacklinksController,
    PageSearchController,
    NotebookPagesController,
    PagesController,
    InternalNotebookPagesController,
    VersionsController,
    RecoveryController,
  ],
  providers: [
    NotebookPageRepository,
    PagesService,
    PageVersionsRepository,
    VersionsService,
    AutomaticVersionsService,
    VersionJobsRepository,
    CollabClient,
    RecoveryService,
  ],
  exports: [PagesService],
})
export class PagesModule {}
