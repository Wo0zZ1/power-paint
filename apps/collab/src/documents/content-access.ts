import { applyUpdate, Doc, encodeStateAsUpdate } from "yjs";

export function canEditOnlyContent(current: Doc, update: Uint8Array): boolean {
  const draft = new Doc();
  try {
    const content = draft.getXmlFragment("content");
    applyUpdate(draft, encodeStateAsUpdate(current));

    let allowed = true;
    draft.on("afterTransaction", ({ changed }) => {
      for (const type of changed.keys()) {
        let root = type;
        while (root.parent) root = root.parent;
        if (!Object.is(root, content)) allowed = false;
      }
    });

    applyUpdate(draft, update);
    // Отложенное обновление ещё не имеет проверяемого родителя в документе.
    return allowed && !draft.store.pendingStructs && !draft.store.pendingDs;
  } catch {
    return false;
  } finally {
    draft.destroy();
  }
}
