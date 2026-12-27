import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AccessRole } from "@power-paint/contracts";
import type { RecoverNotebookPageData } from "@power-paint/contracts";
import { applyUpdate, Doc, encodeStateAsUpdate, XmlElement } from "yjs";

import { CollabClient } from "../clients/collab.client";
import { NotebooksService } from "../notebooks/notebooks.service";

import { isRecoveryPending, NotebookPageRepository } from "./notebook-page.repository";

function attachmentReferences(document: Doc, pageId: string) {
  const references: { id: string; node: XmlElement }[] = [];
  const remaining = document.getXmlFragment("content").toArray();
  while (remaining.length) {
    const node = remaining.pop();
    if (!(node instanceof XmlElement)) continue;
    for (const child of node.toArray()) remaining.push(child);
    if (node.nodeName !== "notebookImage" && node.nodeName !== "notebookFile")
      continue;
    if (node.getAttribute("pageId") !== pageId) continue;
    const id = node.getAttribute("attachmentId");
    if (id) references.push({ id, node });
  }
  return references;
}

@Injectable()
export class RecoveryService {
  constructor(
    private readonly pages: NotebookPageRepository,
    private readonly notebooks: NotebooksService,
    private readonly collab: CollabClient,
  ) {}

  async createCopy(id: string, data: RecoverNotebookPageData, userId: string) {
    const source = await this.pages.findById(id);
    if (!source) throw new NotFoundException("Page not found");
    const { accessRole } = await this.notebooks.getOne(
      source.notebookId,
      userId,
    );
    if (AccessRole[accessRole] < AccessRole.EDITOR)
      throw new ForbiddenException();
    if (!source.deletedAt || isRecoveryPending(source.deletedAt))
      throw new ConflictException("Page is not deleted");

    const state = Uint8Array.from(Buffer.from(data.state, "base64"));
    const document = new Doc();
    try {
      try {
        applyUpdate(document, state);
        if (document.store.pendingStructs || document.store.pendingDs)
          throw new Error("Incomplete recovery state");
      } catch {
        throw new BadRequestException("Invalid notebook recovery state");
      }
      const references = attachmentReferences(document, id);
      const page = await this.pages.reserveRecoveryPage(source.notebookId, data, userId);
      if (!isRecoveryPending(page.deletedAt)) return page;
      if (references.length) {
        const ids = await this.pages.copyAttachments(
          id,
          page.id,
          Array.from(new Set(references.map(({ id }) => id))),
        );
        document.transact(() => {
          for (const { id, node } of references) {
            const copyId = ids.get(id);
            if (!copyId) continue;
            node.setAttribute("attachmentId", copyId);
            node.setAttribute("pageId", page.id);
          }
        });
      }
      const restored = await this.collab.restore(
        page.id,
        references.length ? encodeStateAsUpdate(document) : state,
        new Uint8Array([0, 0]),
        userId,
        data.operationId,
      );
      if (!restored)
        throw new ConflictException("Recovery copy already contains edits");
      return this.pages.publishRecoveryPage(page.id, data.operationId);
    } finally {
      document.destroy();
    }
  }
}
