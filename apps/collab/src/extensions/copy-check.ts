import { CONFIG } from "../config";
import { parseDocumentName } from "../documents/documentName";
import { getPool } from "../pool";

const CHECK_INTERVAL_MS = 60_000;

export async function checkCopies(send = fetch) {
  const pool = getPool();
  const table = CONFIG.DOCUMENTS_TABLE;
  // Перенос срока до HTTP-запроса оставляет повтор после сбоя процесса.
  const batch = await pool.query<{ document_name: string; revision: string }>(`
    WITH due AS (
      SELECT document_name FROM ${table}
      WHERE copy_check_at <= NOW()
      ORDER BY copy_check_at LIMIT 20 FOR UPDATE SKIP LOCKED
    )
    UPDATE ${table} AS doc SET copy_check_at = NOW() + INTERVAL '15 minutes'
    FROM due WHERE doc.document_name = due.document_name
    RETURNING doc.document_name, doc.xmin::text AS revision
  `);
  await Promise.all(
    batch.rows.map(async ({ document_name: name, revision }) => {
      const doc = parseDocumentName(name);
      if (!doc) return;
      const url =
        doc.kind === "board"
          ? new URL(
              `/internal/boards/${doc.id}/exists`,
              CONFIG.BOARDS_SERVICE_URL,
            )
          : new URL(
              `/internal/notebook-pages/${doc.id}/exists`,
              CONFIG.NOTEBOOKS_SERVICE_URL,
            );
      const response = await send(url, {
        signal: AbortSignal.timeout(CONFIG.ACCESS_CHECK_TIMEOUT_MS),
        redirect: "error",
        cache: "no-store",
      }).catch(() => null);
      if (!response?.ok) return;
      const result = await response.json().catch(() => null);
      if (result?.id !== doc.id || typeof result.exists !== "boolean") return;
      // xmin защищает от изменений строки между выдачей задания и ответом сервиса.
      const action = result.exists
        ? `UPDATE ${table} SET copy_check_at = NULL`
        : `DELETE FROM ${table}`;
      await pool.query(
        `${action} WHERE document_name = $1 AND copy_check_at IS NOT NULL AND xmin::text = $2`,
        [name, revision],
      );
    }),
  );
}

export function startCopyChecks() {
  const timer = setInterval(() => {
    void checkCopies().catch((error) =>
      console.error("[copies] Verification failed", error),
    );
  }, CHECK_INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}
