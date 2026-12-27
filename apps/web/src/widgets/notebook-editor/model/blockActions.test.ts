import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

import { changeBlock } from "./blockActions";
test("Перемещение и дублирование сохраняют разметку и отменяются", () => {
  const editor = new Editor({
    extensions: [StarterKit],
    content: "<p>a</p><p><strong>b</strong></p><p>c</p>",
  });
  try {
    editor.commands.setTextSelection(4);
    expect(changeBlock(editor, "upBlock")).toBe(true);
    expect(editor.getHTML()).toBe("<p><strong>b</strong></p><p>a</p><p>c</p>");
    expect(changeBlock(editor, "upBlock")).toBe(false);
    changeBlock(editor, "copyBlock");
    expect(editor.getHTML()).toContain(
      "<p><strong>b</strong></p><p><strong>b</strong></p>",
    );
    changeBlock(editor, "removeBlock");
    expect(editor.getText({ blockSeparator: "" })).toBe("bac");
    editor.commands.undo();
    expect(editor.getText({ blockSeparator: "" })).toBe("bbac");
    editor.setEditable(false);
    expect(changeBlock(editor, "removeBlock")).toBe(false);
  } finally {
    editor.destroy();
  }
});
