import { CONFIG } from "../config";
import { getPool } from "../pool";

interface PageChange {
  sequence: string;
  page_id: string;
  persisted_at: Date;
  user_id: string | null;
  attempts: number;
}

async function deliver(event: PageChange) {
  const { sequence, page_id, persisted_at, user_id, attempts } = event;
  try {
    const token = CONFIG.COLLAB_INTERNAL_TOKEN;
    if (!token) throw new Error("Missing COLLAB_INTERNAL_TOKEN");
    const url = new URL(`/internal/notebook-pages/${page_id}/change-events`, CONFIG.NOTEBOOKS_SERVICE_URL);
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ sequence, persistedAt: persisted_at, userId: user_id ?? undefined }),
      signal: AbortSignal.timeout(CONFIG.ACCESS_CHECK_TIMEOUT_MS),
    });
    if (response.status !== 204) throw new Error(`HTTP ${response.status}`);
    await getPool().query("DELETE FROM collab.page_change_event WHERE sequence = $1 AND attempts = $2", [sequence, attempts]);
  } catch (error) {
    console.warn(`[page change] Failed to deliver ${sequence}: ${String(error)}`);
    await getPool().query(
      `UPDATE collab.page_change_event
       SET available_at = clock_timestamp() + interval '1 second' * power(2, least(attempts, 6))
       WHERE sequence = $1 AND attempts = $2`,
      [sequence, attempts],
    );
  }
}

export async function dispatchPageChanges() {
  const { rows } = await getPool().query<PageChange>(`
    WITH due AS (
      SELECT e.sequence FROM collab.page_change_event e
      WHERE e.available_at <= now() AND NOT EXISTS (
        SELECT 1 FROM collab.page_change_event older
        WHERE older.page_id = e.page_id AND older.sequence < e.sequence
      )
      ORDER BY e.available_at LIMIT 16 FOR UPDATE SKIP LOCKED
    )
    UPDATE collab.page_change_event e
    SET available_at = now() + interval '30 seconds', attempts = attempts + 1
    FROM due WHERE e.sequence = due.sequence RETURNING e.*
  `);
  await Promise.all(rows.map(deliver));
}

export function startPageChangeDispatcher() {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  async function poll() {
    try {
      await dispatchPageChanges();
    } catch (error) {
      console.warn(`[page change] Dispatch failed: ${String(error)}`);
    }
    if (!stopped) {
      timer = setTimeout(poll, 1000);
      timer.unref();
    }
  }

  void poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
