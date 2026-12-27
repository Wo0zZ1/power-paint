import type { Editor } from "@tiptap/core";
import {
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
} from "@tiptap/y-tiptap";
import type * as Y from "yjs";

export type RelativeAnchor = {
  from: Y.RelativePosition;
  to: Y.RelativePosition;
  originalText: string;
};

const getBinding = (editor: Editor) => {
  const binding = ySyncPluginKey.getState(editor.state)?.binding;
  if (!binding) throw new Error("Collaboration binding is not ready");
  return binding;
};

export const createCommentAnchor = ({
  editor,
  from,
  to,
  originalText,
}: {
  editor: Editor;
  from: number;
  to: number;
  originalText: string;
}): RelativeAnchor => {
  const binding = getBinding(editor);
  return {
    from: absolutePositionToRelativePosition(
      from,
      binding.type,
      binding.mapping,
    ),
    to: absolutePositionToRelativePosition(to, binding.type, binding.mapping),
    originalText,
  };
};

export const resolveCommentAnchor = (
  editor: Editor,
  anchor: RelativeAnchor,
) => {
  const binding = getBinding(editor);
  const from = relativePositionToAbsolutePosition(
    binding.doc,
    binding.type,
    anchor.from,
    binding.mapping,
  );
  const to = relativePositionToAbsolutePosition(
    binding.doc,
    binding.type,
    anchor.to,
    binding.mapping,
  );
  if (from === null || to === null || from === to) return null;
  return { from, to };
};
