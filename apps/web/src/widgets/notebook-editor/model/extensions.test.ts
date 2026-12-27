import { Editor } from "@tiptap/core";
import * as Y from "yjs";

import { notebookExtensions } from "./extensions";

test("Передаёт текст, таблицу и список задач в content другой страницы-копии", () => {
  const first = new Y.Doc();
  const second = new Y.Doc();
  const writer = new Editor({ extensions: notebookExtensions(first) });
  writer.commands.setContent(
    "<p>Hello</p><table><tbody><tr><td>cell</td></tr></tbody></table><ul data-type='taskList'><li data-type='taskItem' data-checked='true'><p>done</p></li></ul>",
  );
  Y.applyUpdate(second, Y.encodeStateAsUpdate(first));
  const reader = new Editor({
    extensions: notebookExtensions(second),
    editable: false,
  });
  expect(first.getXmlFragment("content").length).toBe(3);
  expect(reader.getJSON()).toEqual(writer.getJSON());
  expect(reader.getJSON().content?.map((node) => node.type)).toEqual([
    "paragraph",
    "table",
    "taskList",
  ]);
  expect(reader.view.editable).toBe(false);
  reader.destroy();
  writer.destroy();
  second.destroy();
  first.destroy();
});
