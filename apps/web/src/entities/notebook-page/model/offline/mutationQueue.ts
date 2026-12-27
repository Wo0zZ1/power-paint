import type {
  CreateNotebookPageData,
  NotebookPage,
  ReorderNotebookPagesData,
  UpdateNotebookPageData,
} from "@power-paint/contracts";

import {
  NotebookPageConflictError,
  NotebookPageRequestError,
} from "@/entities/notebook-page/model/api";

export type QueuedPageOperation = {
  notebookId: string;
  operationId: string;
  recovery?: boolean;
} & (
  | { kind: "create"; pageId: string; title: string; localPage?: NotebookPage }
  | {
      kind: "rename";
      parentId?: string | null;
      pageId: string;
      title?: string;
      expectedRevision: number;
    }
  | { kind: "reorder"; pages: ReorderNotebookPagesData["pages"] }
);

export interface PageOperationStore {
  load(): Promise<QueuedPageOperation[]>;
  save(
    operations: QueuedPageOperation[],
    acknowledged?: NotebookPage[],
  ): Promise<void>;
}

interface PageOperationApi {
  create(input: {
    notebookId: string;
    data: CreateNotebookPageData;
  }): Promise<NotebookPage>;
  rename(input: {
    pageId: string;
    data: UpdateNotebookPageData;
  }): Promise<NotebookPage>;
  reorder(input: {
    notebookId: string;
    data: ReorderNotebookPagesData;
  }): Promise<NotebookPage[]>;
  getPages(notebookId: string): Promise<NotebookPage[]>;
}

const updateRevisions = (
  operations: QueuedPageOperation[],
  pages: NotebookPage[],
) => {
  for (const page of pages) {
    if (!page.id || typeof page.revision !== "number") continue;
    for (const operation of operations) {
      if (operation.kind === "rename" && operation.pageId === page.id)
        operation.expectedRevision = page.revision;
      if (operation.kind === "reorder")
        for (const item of operation.pages)
          if (item.id === page.id) item.expectedRevision = page.revision;
    }
  }
};

const send = async (operation: QueuedPageOperation, api: PageOperationApi) => {
  if (operation.kind === "create")
    return api.create({
      notebookId: operation.notebookId,
      data: {
        title: operation.title,
        clientPageId: operation.pageId,
        operationId: operation.operationId,
      },
    });
  if (operation.kind === "rename")
    return api.rename({
      pageId: operation.pageId,
      data: {
        ...(operation.title !== undefined && { title: operation.title }),
        ...(operation.parentId !== undefined && {
          parentId: operation.parentId,
        }),
        operationId: operation.operationId,
        expectedRevision: operation.expectedRevision,
      },
    });
  return api.reorder({
    notebookId: operation.notebookId,
    data: { operationId: operation.operationId, pages: operation.pages },
  });
};

export const syncPageOperations = async ({
  store,
  api,
}: {
  store: PageOperationStore;
  api: PageOperationApi;
}) => {
  const queue = await store.load();
  const recovery: QueuedPageOperation[] = [];
  let synced = 0;
  let index = 0;
  let conflicts = 0;

  while (index < queue.length) {
    const operation = queue[index];
    if (operation.recovery) {
      recovery.push(operation);
      index++;
      continue;
    }
    try {
      const result = await send(operation, api);
      queue.splice(index, 1);
      const pages = Array.isArray(result) ? result : [result];
      updateRevisions(queue, pages);
      synced++;
      conflicts = 0;
      await store.save(queue, pages);
      continue;
    } catch (error) {
      if (
        operation.kind === "rename" &&
        operation.parentId &&
        error instanceof NotebookPageRequestError &&
        error.status === 400
      ) {
        // Пока клиент был офлайн, родителя могли удалить или перенести под эту страницу.
        if (operation.title === undefined) {
          queue.splice(index, 1);
          conflicts = 0;
        } else delete operation.parentId;
        await store.save(queue);
        continue;
      }
      if (
        error instanceof NotebookPageConflictError &&
        !error.page.deletedAt &&
        conflicts === 0
      ) {
        conflicts++;
        if (operation.kind === "rename")
          operation.expectedRevision = error.page.revision;
        if (operation.kind === "reorder") {
          const fresh = await api.getPages(operation.notebookId);
          if (
            operation.pages.some(
              (item) => !fresh.some((page) => page.id === item.id),
            )
          ) {
            operation.recovery = true;
            recovery.push(operation);
            index++;
            conflicts = 0;
          }
          updateRevisions(queue, fresh);
        }
        updateRevisions(queue, [error.page]);
        await store.save(queue);
        continue;
      }
      if (
        (error instanceof NotebookPageRequestError && error.status === 404) ||
        (error instanceof NotebookPageConflictError && error.page.deletedAt)
      ) {
        operation.recovery = true;
        recovery.push(operation);
        index++;
        conflicts = 0;
        await store.save(queue);
        continue;
      }
      break;
    }
  }

  return {
    synced,
    recovery,
    remaining: queue.filter((operation) => !operation.recovery).length,
  };
};
