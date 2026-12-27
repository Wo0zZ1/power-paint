import type { NotebookPage } from "@power-paint/contracts";

import { enqueuePageOperation } from "./offlinePages";

export const renameOfflineNotebookPage = ({
  page,
  title,
  parentId,
  actorId,
}: {
  page: NotebookPage;
  title?: string;
  parentId?: string | null;
  actorId: string;
}) =>
  enqueuePageOperation(
    { notebookId: page.notebookId, actorId },
    {
      kind: "rename",
      notebookId: page.notebookId,
      pageId: page.id,
      ...(title !== undefined && { title }),
      ...(parentId !== undefined && { parentId }),
      operationId: crypto.randomUUID(),
      expectedRevision: page.revision,
    },
  );

export const reorderOfflineNotebookPages = ({
  notebookId,
  pages,
  actorId,
}: {
  notebookId: string;
  pages: NotebookPage[];
  actorId: string;
}) =>
  enqueuePageOperation(
    { notebookId, actorId },
    {
      kind: "reorder",
      notebookId,
      operationId: crypto.randomUUID(),
      pages: pages.map((page, index) => ({
        id: page.id,
        position: index + 1,
        expectedRevision: page.revision,
      })),
    },
  );
