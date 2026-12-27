import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
} from "@nestjs/common";
import { createZodDto } from "nestjs-zod";
import * as Y from "yjs";
import { z } from "zod";

import { CollabClient } from "../clients/collab.client";
import { OptionalUserId } from "../currentUserId.decorator";

import { PagesService } from "./pages.service";
import { recheckPages } from "./recheck-pages";

class SearchDto extends createZodDto(
  z.object({
    q: z
      .string()
      .trim()
      .min(1)
      .max(256)
      .refine((q) => !q.includes("\0")),
    after: z.uuid().optional(),
  }),
) {}

function* pageMatches(state: Uint8Array, pattern: RegExp) {
  const document = new Y.Doc();
  try {
    Y.applyUpdate(document, state);
    let count = 0;
    for (const node of document
      .getXmlFragment("content")
      .createTreeWalker(() => true)) {
      if (!(node instanceof Y.XmlText)) continue;
      const value = node
        .toDelta()
        .map(({ insert }: { insert: unknown }) =>
          typeof insert === "string" ? insert : "\uFFFC",
        )
        .join("");
      for (const found of value.matchAll(pattern)) {
        const position = Y.createRelativePositionFromTypeIndex(
          node,
          found.index,
        );
        const end = found.index + found[0].length;
        yield {
          before: value.slice(Math.max(0, found.index - 48), found.index),
          match: found[0],
          after: value.slice(end, end + 48),
          anchor: Buffer.from(Y.encodeRelativePosition(position)).toString(
            "base64url",
          ),
        };
        if (++count === 50) return;
      }
    }
  } finally {
    document.destroy();
  }
}

@Controller("api/notebooks/:notebookId")
export class PageSearchController {
  constructor(
    private readonly pages: PagesService,
    private readonly collab: CollabClient,
  ) {}

  @Get("search")
  @Header("Cache-Control", "private, no-store")
  async find(
    @Param("notebookId", ParseUUIDPipe) id: string,
    @Query() { q, after }: SearchDto,
    @OptionalUserId() actor?: string,
  ) {
    const pages = await this.pages.list(id, actor);
    const start = after ? pages.findIndex((page) => page.id === after) + 1 : 0;
    if (after && !start) throw new BadRequestException("Invalid page cursor");
    const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
    // Ограничиваем число загрузок Yjs за один запрос, даже когда совпадений нет.
    const batch = pages.slice(start, start + 12);
    const items = [];
    for (const page of batch) {
      for (const match of pageMatches(
        await this.collab.getState(page.id),
        pattern,
      ))
        items.push({ pageId: page.id, title: page.title, ...match });
    }
    await recheckPages(this.pages, id, actor, batch);
    return {
      items,
      nextCursor: start + batch.length < pages.length ? batch.at(-1)!.id : null,
    };
  }
}
