import * as Y from "yjs";
import { resourceLinks } from "./resource-links";

test("Индексирует только уникальные внутренние ссылки в содержимом, удаляет исчезнувшие", () => {
  const doc = new Y.Doc();
  const paragraph = new Y.XmlElement("paragraph");
  const text = new Y.XmlText();
  doc.getXmlFragment("content").push([paragraph]);
  paragraph.push([text]);
  const board = "/boards/" + crypto.randomUUID();
  const page = "/notebooks/" + crypto.randomUUID() + "?page=" + crypto.randomUUID();
  for (const href of [board, page, board, "https://external.test"+board, "/boards/bad"]) {
    text.insert(text.length, "text", {link:{href}});
  }
  doc.getMap("comments").set("link", "/boards/" + crypto.randomUUID());
  expect(resourceLinks(doc)).toEqual([board, page]);
  paragraph.delete(0, 1);
  expect(resourceLinks(doc)).toEqual([]);
  doc.destroy();
});
