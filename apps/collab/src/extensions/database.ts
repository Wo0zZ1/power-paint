import { Database } from "@hocuspocus/extension-database";
import type { fetchPayload, storePayload } from "@hocuspocus/server";

import { CONFIG } from "../config";
import { parseDocumentName } from "../documents/documentName";
import { resourceLinks } from "../documents/resource-links";
import { closePool, getPool } from "../pool";

// Таблицу создаёт миграция в packages/db. Раньше сервис делал это сам через
// CREATE TABLE IF NOT EXISTS - то есть обходил миграции и мог с ними разойтись.

// Отложенное сохранение, запланированное до удаления доски, иначе вернуло бы
// строку в таблицу уже после DELETE.
const deletedDocuments = new Set<string>();

export async function fetchDocumentState({
  documentName,
}: Pick<fetchPayload, "documentName">): Promise<Uint8Array | null> {
  const result = await getPool().query<{ state: Buffer }>(
    `SELECT state FROM ${CONFIG.DOCUMENTS_TABLE} WHERE document_name = $1 LIMIT 1`,
    [documentName],
  );

  return result.rows[0]?.state ?? null;
}

async function storeDocument({
  document: liveDocument,
  documentName,
  state,
  context,
}: storePayload): Promise<void> {
  if (deletedDocuments.has(documentName)) return;

  const document = parseDocumentName(documentName);
  const pageId = document?.kind === "notebook-page" ? document.id : null;
  const persist = `
      INSERT INTO ${CONFIG.DOCUMENTS_TABLE} (document_name, state, links)
      VALUES ($1, $2, $3::text[])
      ON CONFLICT (document_name)
      DO UPDATE SET
        copy_check_at = NULL,
        state = EXCLUDED.state,
        links = EXCLUDED.links,
        updated_at = NOW()
    `;
  const values = [documentName, Buffer.from(state), pageId ? resourceLinks(liveDocument) : []];
  if (pageId) {
    // Номер события выдаётся после блокировки документа, в порядке его сохранений.
    await getPool().query(
      `WITH stored AS (${persist} RETURNING document_name)
       INSERT INTO collab.page_change_event (page_id, user_id, persisted_at)
       SELECT $4, $5, clock_timestamp() FROM stored`,
      [...values, pageId, context?.userId ?? null],
    );
  } else {
    await getPool().query(persist, values);
  }
  context?.onVersionRestoreStored?.();
}

export const postgresDatabase = new Database({
  fetch: fetchDocumentState,
  store: storeDocument,
});

export const deleteDocument = async (documentName: string) => {
  deletedDocuments.add(documentName);

  await getPool().query(
    `DELETE FROM ${CONFIG.DOCUMENTS_TABLE} WHERE document_name = $1`,
    [documentName],
  );
};

export const closePostgresStorage = () => closePool();
