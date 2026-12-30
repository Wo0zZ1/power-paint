import { timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import type { onRequestPayload } from "@hocuspocus/server";
import { encodeStateAsUpdate } from "yjs";
import {
  notebookPageAccessChangedSchema,
  parseResourceLink,
} from "@power-paint/contracts";
import { getPool } from "../pool";

import { fetchDocumentState } from "../extensions/database";
import { CONFIG } from "../config";

import {
  ContentStateConflict,
  InvalidContentState,
  previewDocumentContent,
  restoreDocumentContent,
} from "./content";
import { BoardCommentError, readBoardComment } from "./boardComments";
import { parseDocumentName } from "./documentName";
import { boardCopy, insertCopy } from "./duplicate";
import {
  closeNotebookPages,
  publishNotebookPagesInvalidation,
} from "../notebook-invalidation";

const INTERNAL_PREFIX = "/internal/documents/";
const MAX_STATE_BYTES = 32 * 1024 * 1024;

class StateTooLarge extends Error {}

async function readState(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_STATE_BYTES) {
      request.resume();
      throw new StateTooLarge();
    }
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, size);
}

function sendState(response: ServerResponse, state: Uint8Array) {
  response.writeHead(200, { "Content-Type": "application/octet-stream" });
  response.end(Buffer.from(state));
}

function respond(response: ServerResponse, status: number) {
  response.writeHead(status);
  response.end();
  return true;
}

export const handleDocumentRequest = async ({
  request,
  response,
  instance,
}: onRequestPayload): Promise<boolean> => {
  if (!request.url?.startsWith(INTERNAL_PREFIX)) return false;
  const token = CONFIG.COLLAB_INTERNAL_TOKEN;
  if (!token) return respond(response, 503);
  const credential = request.headers.authorization;
  const expectedAuthorization = Buffer.from(`Bearer ${token}`);
  if (
    typeof credential !== "string" ||
    Buffer.byteLength(credential) !== expectedAuthorization.byteLength ||
    !timingSafeEqual(Buffer.from(credential), expectedAuthorization)
  )
    return respond(response, 401);

  if (
    request.method === "POST" &&
    request.url === INTERNAL_PREFIX + "invalidate-pages"
  ) {
    const raw = request.headers["x-page-ids"];
    const parsed = notebookPageAccessChangedSchema.safeParse({
      pageIds: typeof raw === "string" ? raw.split(",") : [],
    });
    if (!parsed.success) return respond(response, 400);
    closeNotebookPages(instance, parsed.data.pageIds);
    publishNotebookPagesInvalidation(parsed.data.pageIds);
    return respond(response, 204);
  }

  if (
    request.method === "GET" &&
    request.url.startsWith(INTERNAL_PREFIX + "backlinks?")
  ) {
    const params = new URLSearchParams(
      request.url.slice(request.url.indexOf("?") + 1),
    );
    const targets = params.getAll("href");
    if (
      !targets.length ||
      targets.length > 2 ||
      targets.some((href) => !parseResourceLink(href))
    )
      return respond(response, 400);
    try {
      const { rows } = await getPool().query<{ document_name: string }>(
        `SELECT document_name FROM ${CONFIG.DOCUMENTS_TABLE} WHERE links && $1::text[]`,
        [targets],
      );
      const ids = rows.flatMap((row) => {
        const doc = parseDocumentName(row.document_name);
        return doc?.kind === "notebook-page" ? [doc.id] : [];
      });
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(ids));
      return true;
    } catch {
      return respond(response, 503);
    }
  }

  const [encodedName, action, extra] = request.url
    .slice(INTERNAL_PREFIX.length)
    .split("/");
  let name: string;
  try {
    name = decodeURIComponent(encodedName);
  } catch {
    return respond(response, 400);
  }
  const parsed = parseDocumentName(name);
  if (!parsed) return respond(response, 400);

  try {
    if (
      request.method === "POST" &&
      parsed.kind === "board" &&
      action === "comment" &&
      extra === undefined
    ) {
      const threadId = request.headers["x-thread-id"];
      const messageId = request.headers["x-message-id"];
      const actor = request.headers["x-user-id"];
      if (
        typeof threadId !== "string" ||
        typeof messageId !== "string" ||
        typeof actor !== "string"
      )
        return respond(response, 400);

      const activeDocument = instance.documents.get(name);
      const state = activeDocument
        ? encodeStateAsUpdate(activeDocument)
        : await fetchDocumentState({ documentName: name });
      if (!state) return respond(response, 409);
      const context = readBoardComment(state, {
        boardId: parsed.id,
        threadId,
        messageId,
        actor,
      });
      response.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      response.end(JSON.stringify(context));
      return true;
    }

    if (
      request.method === "POST" &&
      action === "recheck" &&
      extra === undefined
    ) {
      if (instance.documents.has(name)) return respond(response, 409);
      // Окончательное решение принимает checkCopies после проверки у владельца данных.
      await getPool().query(
        `UPDATE ${CONFIG.DOCUMENTS_TABLE} SET copy_check_at = NOW() WHERE document_name = $1`,
        [name],
      );
      return respond(response, 204);
    }

    if (
      request.method === "POST" &&
      action === "duplicate" &&
      extra === undefined
    ) {
      if (instance.documents.has(name)) return respond(response, 409);
      let state: Uint8Array;
      if (parsed.kind === "board") {
        const source = request.headers["x-source-board"];
        if (
          typeof source !== "string" ||
          parseDocumentName(source)?.kind !== "board"
        )
          return respond(response, 400);
        const active = instance.documents.get(source);
        state = boardCopy(
          active
            ? encodeStateAsUpdate(active)
            : await fetchDocumentState({ documentName: source }),
        );
      } else {
        if (request.headers["content-type"] !== "application/octet-stream")
          return respond(response, 415);
        state = await readState(request);
      }
      return respond(response, (await insertCopy(name, state)) ? 201 : 409);
    }
    if (request.method === "GET" && action === undefined) {
      const activeDocument = instance.documents.get(name);
      const state = activeDocument
        ? encodeStateAsUpdate(activeDocument)
        : await fetchDocumentState({ documentName: name });
      if (!state) return respond(response, 404);

      sendState(response, state);
      return true;
    }

    if (
      request.method !== "POST" ||
      parsed.kind !== "notebook-page" ||
      extra !== undefined ||
      (action !== "preview" && action !== "restore")
    )
      return respond(response, 404);
    if (request.headers["content-type"] !== "application/octet-stream")
      return respond(response, 415);

    if (action === "preview") {
      const preview = await previewDocumentContent(await readState(request));
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(preview));
      return true;
    }

    const expected = request.headers["x-expected-state-sha256"];
    if (typeof expected !== "string" || !/^[a-f0-9]{64}$/.test(expected)) {
      return respond(response, 400);
    }
    const actor = request.headers["x-user-id"];
    const recovery = request.headers["x-content-recovery-id"];
    if (
      recovery !== undefined &&
      (typeof recovery !== "string" ||
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(recovery))
    )
      return respond(response, 400);
    const state = await restoreDocumentContent(
      instance,
      name,
      await readState(request),
      expected,
      typeof actor === "string" ? actor : undefined,
      recovery,
    );
    sendState(response, state);
    return true;
  } catch (error) {
    if (error instanceof BoardCommentError)
      return respond(response, error.status);
    if (error instanceof InvalidContentState) return respond(response, 400);
    if (error instanceof ContentStateConflict) return respond(response, 409);
    if (error instanceof StateTooLarge) return respond(response, 413);
    console.error("[document state] Internal request failed", error);
    return respond(response, 500);
  }
};

export const onDocumentRequest = async (payload: onRequestPayload) => {
  // Hocuspocus считает пустой rejection признаком уже отправленного ответа.
  if (await handleDocumentRequest(payload)) throw undefined;
};
