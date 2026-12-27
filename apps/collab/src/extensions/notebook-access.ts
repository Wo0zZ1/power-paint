import {
  IncomingMessage,
  MessageType,
  type beforeHandleMessagePayload,
  type connectedPayload,
  type Connection,
  type Context,
} from "@hocuspocus/server";
import { messageYjsSyncStep2, messageYjsUpdate } from "y-protocols/sync";
import { applyUpdate } from "yjs";

import { resolveDocumentAccess } from "../documents/access.client";
import { canEditOnlyContent } from "../documents/content-access";
import {
  parseDocumentName,
  type ParsedDocumentName,
} from "../documents/documentName";

const ACCESS_RECHECK_MS = 10_000;
const access = new WeakMap<
  Connection,
  { checkedAt: number; inFlight?: Promise<boolean> }
>();

async function checkAccess(
  connection: Connection,
  room: ParsedDocumentName,
  context: Context,
  force = false,
) {
  const lease = access.get(connection);
  if (!lease) return false;
  if (lease.inFlight) return lease.inFlight;
  if (!force && Date.now() - lease.checkedAt < ACCESS_RECHECK_MS) return true;

  const result = resolveDocumentAccess(room, context.userId)
    .then((role) => {
      const allowed =
        role !== "NONE" && connection.readOnly === (role === "VIEWER");
      if (allowed) lease.checkedAt = Date.now();
      return allowed;
    })
    .catch(() => false);
  lease.inFlight = result;
  try {
    return await result;
  } finally {
    lease.inFlight = undefined;
  }
}

function closeConnection(connection: Connection) {
  access.delete(connection);
  connection.webSocket.close(4403, "Notebook access changed");
}

function attachAccessMonitor(
  connection: Connection,
  room: ParsedDocumentName,
  context: Context,
) {
  if (access.has(connection)) return;
  access.set(connection, { checkedAt: Date.now() });
  const refresh = async () => {
    if (
      !(await checkAccess(connection, room, context, true)) &&
      access.has(connection)
    )
      closeConnection(connection);
  };
  const timer = setInterval(() => void refresh(), ACCESS_RECHECK_MS);
  timer.unref();
  connection.onClose(() => {
    clearInterval(timer);
    access.delete(connection);
  });
}

export async function monitorNotebookAccess({
  connection,
  documentName,
  context,
}: connectedPayload) {
  const room = parseDocumentName(documentName);
  if (
    room?.kind === "notebook-page" &&
    connection.document.hasConnection(connection)
  )
    attachAccessMonitor(connection, room, context);
}

export async function authorizeNotebookMessage({
  connection,
  document,
  documentName,
  context,
  update,
}: beforeHandleMessagePayload) {
  const room = parseDocumentName(documentName);
  if (room?.kind !== "notebook-page") return;
  if (!document.hasConnection(connection))
    throw new Error("Notebook connection is closed");
  // Начальные sync-сообщения могут обрабатываться перед хуком connected.
  attachAccessMonitor(connection, room, context);

  const message = new IncomingMessage(update);
  message.readVarString();
  const type = message.readVarUint();
  const syncType =
    type === MessageType.Sync || type === MessageType.SyncReply
      ? message.readVarUint()
      : undefined;
  const write =
    !connection.readOnly &&
    (syncType === messageYjsSyncStep2 || syncType === messageYjsUpdate);

  if (
    !(await checkAccess(connection, room, context, write)) ||
    !access.has(connection)
  ) {
    if (access.has(connection)) closeConnection(connection);
    throw new Error("Notebook access changed");
  }
  if (write && !context.userId) {
    const content = message.readVarUint8Array();
    if (!canEditOnlyContent(document, content))
      throw new Error("Notebook guests may only edit content");
    // Следующее сообщение может зависеть от этого обновления ещё до штатного ack.
    // Повторное применение в Hocuspocus идемпотентно и подтверждает sync клиенту.
    applyUpdate(document, content, connection);
  }
}
