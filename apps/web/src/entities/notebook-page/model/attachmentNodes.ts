import { Node } from "@tiptap/core";

const attachmentAttributes = {
  attachmentId: { default: "" },
  pageId: { default: "" },
  name: { default: "" },
};

function attachmentNode(name: string, attribute: string) {
  return Node.create({
    name,
    group: "block",
    atom: true,
    addAttributes: () => attachmentAttributes,
    parseHTML: () => [{ tag: `div[${attribute}]` }],
    renderHTML: ({ node }) => [
      "div",
      {
        [attribute]: "",
        "data-attachment-id": node.attrs.attachmentId,
        "data-page-id": node.attrs.pageId,
        "data-name": node.attrs.name,
      },
    ],
  });
}

export const NotebookImage = attachmentNode("notebookImage", "data-notebook-image");
export const NotebookFile = attachmentNode("notebookFile", "data-notebook-file");
