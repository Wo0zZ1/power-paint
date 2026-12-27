import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@power-paint/db";

type Entry = { id: string; parentId: string | null; deletedAt: Date | null };

export function validateParent(
  pages: Entry[],
  pageId: string | undefined,
  parentId: string | null,
) {
  const byId = new Map(pages.map((page) => [page.id, page]));
  const seen = new Set([pageId]);
  let next = parentId;
  while (next) {
    const page = byId.get(next);
    if (!page || seen.has(next) || (next === parentId && page.deletedAt))
      throw new BadRequestException("Invalid parent page");
    seen.add(next);
    next = page.parentId;
  }
}

export async function checkParent(
  tx: Prisma.TransactionClient,
  notebookId: string,
  pageId: string | undefined,
  parentId: string | null,
) {
  // Одновременный перенос двух страниц друг под друга не должен создать цикл.
  await tx.$queryRaw`SELECT id FROM notebooks.notebook WHERE id = ${notebookId} FOR UPDATE`;
  if (!parentId) return;
  const pages = await tx.notebookPage.findMany({
    where: { notebookId },
    select: { id: true, parentId: true, deletedAt: true },
  });
  validateParent(pages, pageId, parentId);
}
