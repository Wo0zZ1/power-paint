import { createHash } from "node:crypto";

import type { Hocuspocus } from "@hocuspocus/server";
import { notebookVersionDiffText } from "@power-paint/contracts";
import * as Y from "yjs";

export class InvalidContentState extends Error {}
export class ContentStateConflict extends Error {}

function readContent<T>(
  state: Uint8Array,
  read: (children: (Y.XmlElement | Y.XmlText)[]) => T,
): T {
  const snapshot = new Y.Doc();
  try {
    Y.applyUpdate(snapshot, state);
    const children = snapshot.getXmlFragment("content").toArray();
    if (
      !children.every(
        (child) => child instanceof Y.XmlElement || child instanceof Y.XmlText,
      )
    ) {
      throw new InvalidContentState();
    }
    return read(children);
  } catch {
    throw new InvalidContentState();
  } finally {
    snapshot.destroy();
  }
}

function plainText(node: Y.XmlElement | Y.XmlText | Y.XmlHook): string {
  if (node instanceof Y.XmlElement)
    return node.toArray().map(plainText).join("");
  if (node instanceof Y.XmlText) {
    return node
      .toDelta()
      .map(({ insert }: { insert: unknown }) =>
        typeof insert === "string" ? insert : "",
      )
      .join("");
  }
  return "";
}

export async function previewDocumentContent(state: Uint8Array) {
  const { diffText, ...data } = readContent(state, (children) => {
    const preview = new Y.Doc();
    try {
      preview
        .getXmlFragment("content")
        .push(children.map((child) => child.clone()));
      return {
        text: children.map(plainText).join("\n"),
        content: Buffer.from(Y.encodeStateAsUpdate(preview)).toString("base64"),
        diffText: notebookVersionDiffText(children),
      };
    } finally {
      preview.destroy();
    }
  });
  return { ...data, diffText: await diffText };
}

export async function restoreDocumentContent(
  instance: Hocuspocus,
  name: string,
  contentState: Uint8Array,
  expectedStateHash: string,
  userId?: string,
  recoveryId?: string,
): Promise<Uint8Array> {
  const children = readContent(contentState, (nodes) =>
    nodes.map((node) => node.clone()),
  );
  let stored = false;
  const connection = await instance.openDirectConnection(name, {
    userId,
    onVersionRestoreStored: () => {
      stored = true;
    },
  });
  let restored: Uint8Array | undefined;
  try {
    await connection.transact((document) => {
      const recovery = recoveryId
        ? document.getMap<string>("page-recovery")
        : undefined;
      if (recoveryId && recovery?.get("operationId") === recoveryId) {
        restored = Y.encodeStateAsUpdate(document);
        return;
      }
      const currentHash = createHash("sha256")
        .update(Y.encodeStateAsUpdate(document))
        .digest("hex");
      if (currentHash !== expectedStateHash) throw new ContentStateConflict();

      const target = document.getXmlFragment("content");
      document.transact(() => {
        target.delete(0, target.length);
        target.insert(0, children);
        if (recoveryId) recovery?.set("operationId", recoveryId);
      });
      restored = Y.encodeStateAsUpdate(document);
    });
  } finally {
    await connection.disconnect();
  }
  // Redis может пропустить store hook, если другая реплика держит блокировку.
  if (!restored || !stored)
    throw new Error("Document restore was not persisted");
  return restored;
}
