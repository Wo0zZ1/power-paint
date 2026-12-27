import type { Editor } from "@tiptap/core";

export const tableActions = [
  "addRowBefore",
  "addRowAfter",
  "deleteRow",
  "addColumnBefore",
  "addColumnAfter",
  "deleteColumn",
  "toggleHeaderRow",
  "deleteTable",
] as const;

export function runTableAction(
  editor: Editor,
  action: (typeof tableActions)[number],
) {
  if (editor.isDestroyed || !editor.isEditable || !editor.isActive("table"))
    return false;
  return editor.commands[action]();
}
