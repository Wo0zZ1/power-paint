import type { NotebookPage, NotebookWithAccess } from "@power-paint/contracts";

import type { QueuedPageOperation } from "./mutationQueue";

export interface PageScope {
  notebookId: string;
  actorId: string | null;
}

export interface PageSnapshot {
  notebook?: NotebookWithAccess;
  pages?: NotebookPage[];
  missingPages: NotebookPage[];
  operations: QueuedPageOperation[];
}

const DATABASE_NAME = "power-paint-notebooks";
const DATABASE_VERSION = 2;
const STORE = "scoped-page-metadata";
export const NOTEBOOK_METADATA_CHANGED = "notebook-metadata-changed";

export const pageScopeKey = ({ notebookId, actorId }: PageScope) =>
  JSON.stringify([actorId, notebookId]);

const openDatabase = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });

async function accessSnapshot(
  scope: PageScope,
  update?: (current: PageSnapshot) => PageSnapshot,
): Promise<PageSnapshot> {
  const database = await openDatabase();
  const key = pageScopeKey(scope);
  try {
    const snapshot = await new Promise<PageSnapshot>((resolve, reject) => {
      const transaction = database.transaction(
        STORE,
        update ? "readwrite" : "readonly",
      );
      const store = transaction.objectStore(STORE);
      const request = store.get(key);
      let result: PageSnapshot;
      request.onsuccess = () => {
        result = request.result ?? { operations: [], missingPages: [] };
        if (update) {
          result = update(result);
          store.put(result, key);
        }
      };
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error);
    });
    if (update)
      window.dispatchEvent(
        new CustomEvent(NOTEBOOK_METADATA_CHANGED, { detail: key }),
      );
    return snapshot;
  } finally {
    database.close();
  }
}

export const readPageSnapshot = (scope: PageScope) => accessSnapshot(scope);

export const updatePageSnapshot = (
  scope: PageScope,
  update: (current: PageSnapshot) => PageSnapshot,
) => accessSnapshot(scope, update);

export const recordServerPages = (scope: PageScope, pages: NotebookPage[]) =>
  updatePageSnapshot(scope, (snapshot) => {
    const freshIds = new Set(pages.map((page) => page.id));
    const missing = new Map(
      [...(snapshot.pages ?? []), ...snapshot.missingPages]
        .filter((page) => !freshIds.has(page.id))
        .map((page) => [page.id, page]),
    );
    return { ...snapshot, pages, missingPages: Array.from(missing.values()) };
  });
