import { Prisma, type PrismaClient } from "./generated";
import { TRASH_RETENTION_MS } from "./index";

const INTERVAL_MS = 60_000;
const BATCH_SIZE = 20;
type Material = "board" | "notebook";

export const trashCutoff = () => new Date(Date.now() - TRASH_RETENTION_MS);

export function startTrashWorker(run: () => Promise<void>) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let running: Promise<void>;
  function tick() {
    running = run()
      .catch(() => {
        console.error("[trash] Cleanup failed, retrying on the next pass");
      })
      .finally(() => {
        if (!stopped) timer = setTimeout(tick, INTERVAL_MS);
      });
  }
  tick();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
  };
}

export function purgeExpired(client: PrismaClient, kind: Material) {
  const resource =
    kind === "board"
      ? Prisma.sql`boards.board`
      : Prisma.sql`notebooks.notebook`;
  const trash =
    kind === "board"
      ? Prisma.sql`boards.board_trash`
      : Prisma.sql`notebooks.notebook_trash`;
  // Блокируем обе строки. Восстановление, уже взявшее блокировку, выигрывает гонку.
  return client.$executeRaw`
    WITH expired AS (
      SELECT t.resource_id FROM ${trash} t
      JOIN ${resource} r ON r.id = t.resource_id
      WHERE t.deleted_at <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - ${TRASH_RETENTION_MS} * INTERVAL '1 millisecond'
      ORDER BY t.deleted_at, t.resource_id LIMIT ${BATCH_SIZE}
      FOR UPDATE OF r, t SKIP LOCKED
    )
    DELETE FROM ${resource} r USING expired e WHERE r.id = e.resource_id
  `;
}

export function claimDocuments(client: PrismaClient, kind: Material) {
  const queue =
    kind === "board"
      ? Prisma.sql`boards.board_cleanup`
      : Prisma.sql`notebooks.page_cleanup`;
  return client.$queryRaw<{ id: string }[]>`
    WITH due AS (
      SELECT id FROM ${queue} WHERE available_at <= NOW()
      ORDER BY available_at LIMIT ${BATCH_SIZE} FOR UPDATE SKIP LOCKED
    )
    UPDATE ${queue} q SET available_at = NOW() + INTERVAL '5 minutes'
    FROM due WHERE q.id = due.id RETURNING q.id
  `;
}
