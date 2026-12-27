import type { AnyExtension } from "@tiptap/core";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import { TableKit } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";

export function notebookContentExtensions(
  math = { inline: InlineMath, block: BlockMath },
  attachments: AnyExtension[] = [],
) {
  return [
    StarterKit.configure({
      undoRedo: false,
      link: { openOnClick: false },
      trailingNode: false,
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit,
    math.inline,
    math.block,
    ...attachments,
  ];
}
