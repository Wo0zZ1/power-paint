import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Selection, NodeSelection } from "@tiptap/pm/state";
export const blockActions = [
  "upBlock",
  "downBlock",
  "copyBlock",
  "removeBlock",
] as const;
export function changeBlock(
  editor: Editor,
  action: (typeof blockActions)[number] | number,
) {
  if (editor.isDestroyed || !editor.isEditable) return false;
  const { doc, selection, tr } = editor.state;
  const index = selection.$from.index(0);
  const node = doc.maybeChild(index);
  if (!node) return false;
  const start = selection.$from.depth
    ? selection.$from.before(1)
    : selection.from;
  const end = start + node.nodeSize;
  let dest = start;
  if (action === "removeBlock") tr.delete(start, end);
  else if (action === "copyBlock") {
    dest = end;
    tr.insert(dest, node);
  } else {
    const target =
      typeof action === "number"
        ? action
        : index + (action === "upBlock" ? -1 : 1);
    if (target === index || target < 0 || target >= doc.childCount)
      return false;
    dest = 0;
    doc.forEach((child, _, i) => {
      if (i !== index && (i < target || (target > index && i === target)))
        dest += child.nodeSize;
    });
    tr.delete(start, end).insert(dest, node);
  }
  if (action !== "removeBlock")
    tr.setSelection(
      node.isAtom
        ? NodeSelection.create(tr.doc, dest)
        : Selection.near(tr.doc.resolve(dest + 1)),
    );
  editor.view.dispatch(closeHistory(tr).scrollIntoView());
  return true;
}
