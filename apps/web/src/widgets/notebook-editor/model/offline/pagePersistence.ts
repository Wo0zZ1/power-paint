import { IndexeddbPersistence } from "y-indexeddb";
import { applyUpdate, Doc, encodeStateAsUpdate } from "yjs";
import type { Transaction } from "yjs";

interface PendingStore {
  read(): Promise<[string, Uint8Array][]>;
  put(key: string, update: Uint8Array): void | Promise<void>;
  remove(keys: string[]): Promise<void>;
}

const cacheName = (pageId: string, actorId: string | null) =>
  `notebook-page:${actorId ?? "guest"}:${pageId}`;

const openPendingDatabase = (pageId: string, actorId: string | null) =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(
      `${cacheName(pageId, actorId)}:pending`,
      2,
    );
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("writes")) database.createObjectStore("writes");
      if (!database.objectStoreNames.contains("recovery")) database.createObjectStore("recovery");
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });

const createPendingStore = (
  pageId: string,
  actorId: string | null,
): PendingStore => {
  return {
    async read() {
      const database = await openPendingDatabase(pageId, actorId);
      const transaction = database.transaction("writes", "readonly");
      const store = transaction.objectStore("writes");
      const entries: [string, Uint8Array][] = [];
      await new Promise<void>((resolve, reject) => {
        const request = store.openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) {
            resolve();
            return;
          }
          const update = cursor.value instanceof Uint8Array ? cursor.value : cursor.value?.value;
          if (update instanceof Uint8Array) entries.push([String(cursor.key), update]);
          cursor.continue();
        };
        request.onerror = () => reject(request.error);
      });
      database.close();
      return entries;
    },
    async put(key, update) {
      const database = await openPendingDatabase(pageId, actorId);
      const transaction = database.transaction("writes", "readwrite");
      const store = transaction.objectStore("writes");
      try {
        if (store.keyPath) store.put({ key, value: update });
        else store.put(update, key);
        await committed(transaction);
      } finally {
        database.close();
      }
    },
    async remove(keys) {
      const database = await openPendingDatabase(pageId, actorId);
      const transaction = database.transaction("writes", "readwrite");
      const store = transaction.objectStore("writes");
      try {
        for (const key of keys) store.delete(key);
        await committed(transaction);
      } finally {
        database.close();
      }
    },
  };
};

const committed = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });

export const trackPageChanges = async (document: Doc, store: PendingStore) => {
  const keys = new Set<string>();
  const writes = new Map<string, Promise<void>>();
  const persisted = await store.read();
  for (const [key, update] of persisted) {
    keys.add(key);
    applyUpdate(document, update);
  }
  const content = document.getXmlFragment("content");
  let contentChanged = false;
  const onContentChange = () => {
    contentChanged = true;
  };
  const onUpdate = (
    update: Uint8Array,
    _origin: unknown,
    _document: Doc,
    transaction: Transaction,
  ) => {
    if (!transaction.local) {
      contentChanged = false;
      return;
    }
    if (!contentChanged) return;
    contentChanged = false;
    const key = crypto.randomUUID();
    keys.add(key);
    const write = Promise.resolve(store.put(key, update));
    writes.set(key, write);
    void write.catch(console.error);
  };
  content.observeDeep(onContentChange);
  document.on("update", onUpdate);

  return {
    async clearSynced() {
      const confirmed = Array.from(keys);
      await Promise.all(confirmed.map((key) => writes.get(key)));
      await store.remove(confirmed);
      for (const key of confirmed) {
        keys.delete(key);
        writes.delete(key);
      }
    },
    destroy() {
      content.unobserveDeep(onContentChange);
      document.off("update", onUpdate);
    },
  };
};

export const bindPageContent = async (
  pageId: string,
  actorId: string | null,
  document: Doc,
) => {
  const persistence = new IndexeddbPersistence(
    cacheName(pageId, actorId),
    document,
  );
  await persistence.whenSynced;
  const tracker = await trackPageChanges(
    document,
    createPendingStore(pageId, actorId),
  );
  return {
    clearSynced: tracker.clearSynced,
    destroy: () => {
      tracker.destroy();
      void persistence.destroy();
    },
  };
};

export const hasPendingPageContent = async (pageId: string, actorId: string) =>
  (await createPendingStore(pageId, actorId).read()).length > 0;

const toBase64 = (state: Uint8Array) => {
  let binary = "";
  for (let offset = 0; offset < state.length; offset += 0x8000)
    binary += String.fromCharCode(...state.subarray(offset, offset + 0x8000));
  return btoa(binary);
};

type RecoveryBatch = {
  clientPageId: string;
  operationId: string;
  state: string;
  keys: string[];
};

async function stageRecovery(
  pageId: string,
  actorId: string,
  state: string,
  keys: string[],
): Promise<RecoveryBatch> {
  const database = await openPendingDatabase(pageId, actorId);
  try {
    const transaction = database.transaction("recovery", "readwrite");
    const store = transaction.objectStore("recovery");
    const completion = committed(transaction);
    let batch: RecoveryBatch | undefined;
    const request = store.get("batch");
    request.onsuccess = () => {
      batch = request.result;
      if (!batch) {
        batch = { clientPageId: crypto.randomUUID(), operationId: crypto.randomUUID(), state, keys };
        store.put(batch, "batch");
      }
    };
    await completion;
    if (!batch) throw new Error("Recovery batch unavailable");
    return batch;
  } finally {
    database.close();
  }
}

export const readRecoveryContent = async (pageId: string, actorId: string) => {
  const store = createPendingStore(pageId, actorId);
  const entries = await store.read();
  if (entries.length === 0) return null;
  const document = new Doc();
  const persistence = new IndexeddbPersistence(
    cacheName(pageId, actorId),
    document,
  );
  try {
    await persistence.whenSynced;
    for (const [, update] of entries) applyUpdate(document, update);
    const state = encodeStateAsUpdate(document);
    return await stageRecovery(pageId, actorId, toBase64(state), entries.map(([key]) => key));
  } finally {
    await persistence.destroy();
    document.destroy();
  }
};

export async function acknowledgeRecovery(
  pageId: string,
  actorId: string,
  operationId: string,
) {
  const database = await openPendingDatabase(pageId, actorId);
  try {
    const transaction = database.transaction(["writes", "recovery"], "readwrite");
    const store = transaction.objectStore("recovery");
    const completion = committed(transaction);
    const request = store.get("batch");
    request.onsuccess = () => {
      const batch: RecoveryBatch | undefined = request.result;
      if (batch?.operationId !== operationId) return;
      for (const key of batch.keys) transaction.objectStore("writes").delete(key);
      store.delete("batch");
    };
    await completion;
  } finally {
    database.close();
  }
}
