import { Doc, XmlText, applyUpdate, encodeStateAsUpdate } from "yjs";

import { trackPageChanges } from "./pagePersistence";

const storage = () => {
  const entries = new Map<string, Uint8Array>();
  return {
    entries,
    read: async () => [...entries],
    put: (key: string, update: Uint8Array) => { entries.set(key, update); },
    remove: async (keys: string[]) => { keys.forEach((key) => entries.delete(key)); },
  };
};
const insert = (doc: Doc, text: string) => {
  const node = new XmlText();
  node.insert(0, text);
  doc.getXmlFragment("content").insert(0, [node]);
};

test("Возвращает неподтверждённые правки после перезапуска и сливает их с удалёнными", async () => {
  const store = storage();
  const doc = new Doc();
  const tracker = await trackPageChanges(doc, store);
  insert(doc, "локально");
  tracker.destroy();
  const restarted = new Doc();
  const next = await trackPageChanges(restarted, store);
  const remote = new Doc();
  insert(remote, "удалённо");
  applyUpdate(restarted, encodeStateAsUpdate(remote));
  expect(restarted.getXmlFragment("content").toString()).toContain("локально");
  expect(restarted.getXmlFragment("content").toString()).toContain("удалённо");
  expect(store.entries.size).toBe(1);
  await next.clearSynced();
  expect(store.entries.size).toBe(0);
  next.destroy();
});

test("Подтверждение одной вкладки сохраняет неподтверждённые изменения соседней", async () => {
  const store = storage();
  const first = new Doc();
  const second = new Doc();
  const firstTracker = await trackPageChanges(first, store);
  const secondTracker = await trackPageChanges(second, store);
  first.getMap("comments").set("thread", "comment");
  expect(store.entries.size).toBe(0);
  insert(first, "a");
  insert(second, "b");
  await firstTracker.clearSynced();
  expect(store.entries.size).toBe(1);
  firstTracker.destroy();
  secondTracker.destroy();
});

test("Подтверждение сохраняет локальное изменение, сделанное во время записи ack", async () => {
  const store = storage();
  const document = new Doc();
  const tracker = await trackPageChanges(document, store);
  insert(document, "первая");
  const ack = tracker.clearSynced();
  insert(document, "следующая");
  await ack;
  expect(store.entries.size).toBe(1);
  await tracker.clearSynced();
  expect(store.entries.size).toBe(0);
  tracker.destroy();
  document.destroy();
});
