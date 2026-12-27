import type { NotebookPage } from "@power-paint/contracts";

import { NotebookPagesApi } from "../api";

import {
  pageScopeKey,
  updatePageSnapshot,
  readPageSnapshot,
  type PageScope,
  type PageSnapshot,
} from "./metadataStore";
import { syncPageOperations, type QueuedPageOperation } from "./mutationQueue";

const operationApi = {
  create: NotebookPagesApi.createOne,
  rename: NotebookPagesApi.updateOne,
  reorder: NotebookPagesApi.reorder,
  getPages: (notebookId: string) => NotebookPagesApi.getAll({ notebookId }),
};

export const enqueuePageOperation = (
  scope: PageScope,
  operation: QueuedPageOperation,
) =>
  updatePageSnapshot(scope, (snapshot) => ({
    ...snapshot,
    operations: [...snapshot.operations, operation],
  }));

export const createOfflineNotebookPage = async ({
  notebookId,
  title,
  position,
  createdBy,
  pageId,
  operationId,
}: {
  notebookId: string;
  title: string;
  position: number;
  createdBy: string;
  pageId: string;
  operationId: string;
}) => {
  const now = new Date();
  const page: NotebookPage = {
    id: pageId,
    notebookId,
    title,
    position,
    revision: 1,
    createdBy,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  const snapshot = await enqueuePageOperation(
    { notebookId, actorId: createdBy },
    {
      kind: "create",
      notebookId,
      pageId,
      title,
      operationId,
      localPage: page,
    },
  );
  return { page, snapshot };
};

export function applyPageOperations(
  pages: NotebookPage[],
  operations: QueuedPageOperation[],
) {
  const byId = new Map(pages.map((page) => [page.id, page]));
  for (const operation of operations) {
    if (operation.recovery) continue;
    if (
      operation.kind === "create" &&
      operation.localPage &&
      !byId.has(operation.pageId)
    )
      byId.set(operation.pageId, operation.localPage);
    if (operation.kind === "rename") {
      const page = byId.get(operation.pageId);
      if (page)
        byId.set(page.id, {
          ...page,
          ...(operation.parentId !== undefined && {
            parentId: operation.parentId,
          }),
          ...(operation.title !== undefined && { title: operation.title }),
        });
    }
    if (operation.kind === "reorder")
      for (const { id, position } of operation.pages) {
        const page = byId.get(id);
        if (page) byId.set(id, { ...page, position });
      }
  }
  return Array.from(byId.values()).sort(
    (left, right) => left.position - right.position,
  );
}

type SyncResult = Awaited<ReturnType<typeof syncPageOperations>>;

const activeSyncs = new Map<string, Promise<SyncResult>>();

async function syncScope(scope: PageScope): Promise<SyncResult> {
  const snapshot = await readPageSnapshot(scope);
  const initialIds = new Set(
    snapshot.operations.map((operation) => operation.operationId),
  );
  return syncPageOperations({
    api: operationApi,
    store: {
      load: async () => snapshot.operations,
      async save(operations, acknowledged) {
        await updatePageSnapshot(scope, (current): PageSnapshot => {
          const pages = new Map(current.pages?.map((page) => [page.id, page]));
          for (const page of acknowledged ?? []) {
            const previous = pages.get(page.id);
            if (!previous || page.revision >= previous.revision)
              pages.set(page.id, page);
          }
          return {
            ...current,
            pages: acknowledged?.length
              ? Array.from(pages.values()).sort(
                  (left, right) => left.position - right.position,
                )
              : current.pages,
            operations: [
              ...operations,
              ...current.operations.filter(
                (operation) => !initialIds.has(operation.operationId),
              ),
            ],
          };
        });
      },
    },
  });
}

export function syncNotebookPageOperations(scope: PageScope) {
  const key = pageScopeKey(scope);
  const active = activeSyncs.get(key);
  if (active) return active;
  const sync = () => syncScope(scope);
  const task = (async () => {
    if (navigator.locks)
      return navigator.locks.request(`notebook-pages:${key}`, sync);
    return sync();
  })().finally(() => activeSyncs.delete(key));
  activeSyncs.set(key, task);
  return task;
}
