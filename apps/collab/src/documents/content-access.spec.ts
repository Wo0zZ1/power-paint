import {
  applyUpdate,
  Doc,
  encodeStateAsUpdate,
  encodeStateVector,
  XmlElement,
  XmlText,
} from "yjs";

import { canEditOnlyContent } from "./content-access";

function appendParagraph(doc: Doc) {
  const paragraph = new XmlElement("paragraph");
  const text = new XmlText();
  text.insert(0, "Plan");
  paragraph.insert(0, [text]);
  doc.getXmlFragment("content").push([paragraph]);
}

function withDraft(run: (current: Doc, draft: Doc) => void) {
  const current = new Doc();
  const draft = new Doc();
  try {
    appendParagraph(current);
    current.getMap("comments").set("thread", "Reviewed");
    applyUpdate(draft, encodeStateAsUpdate(current));
    run(current, draft);
  } finally {
    current.destroy();
    draft.destroy();
  }
}

test("Разрешает правку вложенного текста и удаление блока в content", () => {
  withDraft((current, draft) => {
    const root = draft.getXmlFragment("content");
    root.delete(0, 1);
    appendParagraph(draft);
    expect(
      canEditOnlyContent(
        current,
        encodeStateAsUpdate(draft, encodeStateVector(current)),
      ),
    ).toBe(true);
  });
});

test("Оставляет комментарии и служебные данные неизменными при гостевом редактировании", () => {
  withDraft((current, draft) => {
    draft.getMap("comments").set("thread", "Updated");
    expect(
      canEditOnlyContent(
        current,
        encodeStateAsUpdate(draft, encodeStateVector(current)),
      ),
    ).toBe(false);
    expect(current.getMap("comments").get("thread")).toBe("Reviewed");
  });
});
