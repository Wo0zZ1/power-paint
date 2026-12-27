import { Editor } from "@tiptap/core";
import * as Y from "yjs";

import { notebookExtensions } from "../extensions";

import { createCommentAnchor, resolveCommentAnchor } from "./commentAnchors";

const setup = () => {
  const document = new Y.Doc();
  const editor = new Editor({ extensions: notebookExtensions(document) });
  editor.commands.setContent("<p>hello</p>");
  return { document, editor };
};

describe("commentAnchors", () => {
  test("Вставка перед привязкой сохраняет исходный фрагмент", () => {
    const { document, editor } = setup();
    const anchor = createCommentAnchor({
      editor,
      from: 2,
      to: 4,
      originalText: "el",
    });

    editor.commands.insertContentAt(1, "a");

    expect(resolveCommentAnchor(editor, anchor)).toEqual({ from: 3, to: 5 });
    expect(anchor.originalText).toBe("el");
    editor.destroy();
    document.destroy();
  });

  test("Редактирование внутри диапазона расширяет конец", () => {
    const { document, editor } = setup();
    const anchor = createCommentAnchor({
      editor,
      from: 2,
      to: 4,
      originalText: "el",
    });

    editor.commands.insertContentAt(3, "x");

    expect(resolveCommentAnchor(editor, anchor)).toEqual({ from: 2, to: 5 });
    editor.destroy();
    document.destroy();
  });

  test("Удаление фрагмента оставляет orphan с исходным текстом", () => {
    const { document, editor } = setup();
    const anchor = createCommentAnchor({
      editor,
      from: 1,
      to: 6,
      originalText: "hello",
    });

    editor.commands.deleteRange({ from: 1, to: 6 });

    expect(resolveCommentAnchor(editor, anchor)).toBeNull();
    expect(anchor.originalText).toBe("hello");
    editor.destroy();
    document.destroy();
  });
});
