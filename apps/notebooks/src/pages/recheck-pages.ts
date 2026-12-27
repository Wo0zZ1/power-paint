import { NotFoundException } from "@nestjs/common";
import type { PagesService } from "./pages.service";

// Доступ и состав тетради могут измениться, пока Collab читает страницы.
export async function recheckPages(
  service: PagesService,
  notebookId: string,
  actor: string | undefined,
  used: ReadonlyArray<{ id: string }>,
) {
  const visible = new Set(
    (await service.list(notebookId, actor)).map((page) => page.id),
  );
  if (used.some((page) => !visible.has(page.id)))
    throw new NotFoundException("Page not found");
}
