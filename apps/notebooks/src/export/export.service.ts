import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
  Injectable,
  PayloadTooLargeException,
} from "@nestjs/common";
import { ATTACHMENT_MAX_FILE_SIZE_BYTES } from "@power-paint/contracts";

import { AttachmentsService } from "../attachments/attachments.service";
import { CollabClient } from "../clients/collab.client";
import { NotebooksService } from "../notebooks/notebooks.service";
import { PagesService } from "../pages/pages.service";
import { recheckPages } from "../pages/recheck-pages";

import { notebookHeading, renderPage } from "./documentRenderer";
import { PdfRenderer } from "./pdf.renderer";

const MAX_PAGES = 100;
const MAX_BYTES = 32 * 1024 * 1024;
const imageTypes = new Set([
  "image/avif",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);

@Injectable()
export class ExportService {
  constructor(
    private readonly pages: PagesService,
    private readonly books: NotebooksService,
    private readonly collab: CollabClient,
    private readonly attachments: AttachmentsService,
    private readonly pdf: PdfRenderer,
  ) {}

  async page(id: string, userId?: string) {
    const { page } = await this.pages.getOne(id, userId);
    const { notebook } = await this.books.getOne(page.notebookId, userId);
    const result = await this.generate(
      notebook.name,
      [page],
      page.title || notebook.name,
      userId,
    );
    await this.pages.getOne(id, userId);
    return result;
  }

  async notebook(id: string, userId?: string, selectedIds?: string[]) {
    const { notebook } = await this.books.getOne(id, userId);
    const pages = await this.pages.list(id, userId);
    const render = async (chosen: typeof pages) => {
      const result = await this.generate(
        notebook.name,
        chosen,
        notebook.name,
        userId,
      );
      await recheckPages(this.pages, id, userId, chosen);
      return result;
    };
    if (!selectedIds) return render(pages);
    const selected = new Set(selectedIds);
    if (!selected.size || selected.size !== selectedIds.length)
      throw new BadRequestException("Invalid page selection");
    const ids = new Set(pages.map((page) => page.id));
    if (selectedIds.some((pageId) => !ids.has(pageId)))
      throw new NotFoundException("Page not found");
    const children = new Map<string, typeof pages>();
    for (const page of pages) {
      const key = page.parentId && ids.has(page.parentId) ? page.parentId : "";
      const siblings = children.get(key) ?? [];
      siblings.push(page);
      children.set(key, siblings);
    }
    const stack = [...(children.get("") ?? [])].reverse();
    const ordered: typeof pages = [];
    while (stack.length) {
      const page = stack.pop()!;
      if (selected.has(page.id)) ordered.push(page);
      const nested = children.get(page.id);
      if (nested)
        for (let i = nested.length - 1; i >= 0; i--) stack.push(nested[i]);
    }
    if (ordered.length !== selected.size)
      throw new BadRequestException("Invalid page tree");
    return render(ordered);
  }

  private async generate(
    title: string,
    pages: { id: string; title: string }[],
    name: string,
    userId?: string,
  ) {
    if (pages.length > MAX_PAGES)
      throw new PayloadTooLargeException("PDF exceeds 100 notebook pages");
    let used = 0;
    let html = notebookHeading(title);
    for (const page of pages) {
      const state = await this.collab.getState(page.id);
      used += state.byteLength;
      if (used > MAX_BYTES)
        throw new PayloadTooLargeException("PDF content exceeds 32 MiB");
      const section = await renderPage(page.title, state, async (id) => {
        const image = await this.image(page.id, id, userId);
        used += image.length;
        if (used > MAX_BYTES)
          throw new PayloadTooLargeException("PDF content exceeds 32 MiB");
        return image;
      });
      html += section;
      if (Buffer.byteLength(html) > MAX_BYTES)
        throw new PayloadTooLargeException("PDF content exceeds 32 MiB");
    }
    return {
      bytes: await this.pdf.render(html),
      name:
        name.replace(/[^\p{L}\p{N}\p{M}_ .-]/gu, "_").slice(0, 120) ||
        "notebook",
    };
  }

  private async image(pageId: string, id: string, userId?: string) {
    const { url } = await this.attachments.getSignedUrl(pageId, id, userId);
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    }).catch(() => {
      throw new BadGatewayException("Failed to download PDF attachment");
    });
    const mime = response.headers
      .get("content-type")
      ?.split(";")[0]
      .trim()
      .toLowerCase();
    if (!response.ok || !response.body || !mime || !imageTypes.has(mime)) {
      await response.body?.cancel();
      throw new BadGatewayException("Invalid PDF image attachment");
    }
    const chunks: Uint8Array[] = [];
    let length = 0;
    const reader = response.body.getReader();
    try {
      for (;;) {
        const result = await reader.read();
        if (result.done) break;
        length += result.value.length;
        if (length > ATTACHMENT_MAX_FILE_SIZE_BYTES) {
          await reader.cancel();
          throw new PayloadTooLargeException("PDF image is too large");
        }
        chunks.push(result.value);
      }
    } finally {
      reader.releaseLock();
    }
    return (
      "data:" + mime + ";base64," + Buffer.concat(chunks).toString("base64")
    );
  }
}
