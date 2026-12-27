import { Editor } from "@tiptap/core";
import * as Y from "yjs";

import { NotebookFile, NotebookImage } from "./attachmentNodes";
import { notebookExtensions } from "./extensions";

test("Сохраняет только ссылки на вложения без постоянного или signed URL", () => {
  const document = new Y.Doc();
  const editor = new Editor({
    extensions: notebookExtensions(document, undefined, [
      NotebookImage,
      NotebookFile,
    ]),
  });

  editor.commands.insertContent([
    {
      type: "notebookImage",
      attrs: { attachmentId: "image-1", pageId: "page-1", name: "Preview" },
    },
    {
      type: "notebookFile",
      attrs: { attachmentId: "file-1", pageId: "page-1", name: "Document" },
    },
  ]);

  const nodes = editor.getJSON().content;
  expect(nodes?.map((node) => node.type)).toEqual([
    "notebookImage",
    "notebookFile",
  ]);
  expect(nodes?.[0].attrs).toEqual({
    attachmentId: "image-1",
    pageId: "page-1",
    name: "Preview",
  });
  expect(JSON.stringify(editor.getJSON())).not.toContain("url");
  editor.destroy();
  document.destroy();
});
