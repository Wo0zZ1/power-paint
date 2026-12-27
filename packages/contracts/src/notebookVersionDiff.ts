interface SnapshotNode {
  nodeName?: string;
  toArray?(): SnapshotNode[];
  toDelta?(): { insert?: unknown }[];
  toString(): string;
}

export const NOTEBOOK_CHANGED_BLOCK_PREFIX = "\u0001notebook-block:";

const complexBlocks = new Set([
  "inlineMath",
  "blockMath",
  "table",
  "notebookImage",
  "notebookFile",
]);

async function textForDiff(node: SnapshotNode): Promise<string> {
  if (node.nodeName && complexBlocks.has(node.nodeName)) {
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(node.toString()),
    );
    const key = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    return `\n${NOTEBOOK_CHANGED_BLOCK_PREFIX}${key}\n`;
  }
  if (node.toDelta)
    return node
      .toDelta()
      .map(({ insert }) => (typeof insert === "string" ? insert : ""))
      .join("");
  if (!node.toArray) return "";
  return (await Promise.all(node.toArray().map(textForDiff))).join("");
}

export async function notebookVersionDiffText(nodes: SnapshotNode[]) {
  return (await Promise.all(nodes.map(textForDiff))).join("\n");
}
