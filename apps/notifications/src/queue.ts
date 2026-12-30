import type { Pool } from "pg";

import { deliver, type Delivery, type DeliveryServices } from "./delivery";
import { emailEnabled } from "./preferences";

export function queue(
  db: Pool,
  transport: Pick<DeliveryServices, "send" | "recipient">,
) {
  const services: DeliveryServices = {
    ...transport,
    async current(job) {
      const {
        rows: [row],
      } = await db.query(
        `
     SELECT p.settings FROM notifications.delivery d
     LEFT JOIN notifications.preference p ON p.user_id=d.recipient_id
     WHERE d.id=$1 AND d.lease=$2 AND d.next_attempt_at>now()
       AND (d.expires_at IS NULL OR d.expires_at>now())`,
        [job.id, job.lease],
      );
      if (!row) return false;
      return emailEnabled(job.kind, row.settings);
    },
    async finish(job, status) {
      await db.query(
        "UPDATE notifications.delivery SET status=$3,lease=NULL,next_attempt_at=NULL WHERE id=$1 AND lease=$2",
        [job.id, job.lease, status],
      );
      if (status === "failed")
        console.error("[notifications] Delivery attempts exhausted", job.id);
    },
    async retry(job, seconds) {
      await db.query(
        "UPDATE notifications.delivery SET lease=NULL,next_attempt_at=now()+$3 * interval '1 second' WHERE id=$1 AND lease=$2",
        [job.id, job.lease, seconds],
      );
    },
  };
  return async function processBatch() {
    const { rows } = await db.query<Delivery>(`
     WITH due AS (
        SELECT id FROM notifications.delivery WHERE next_attempt_at<=now()
        ORDER BY next_attempt_at,id LIMIT 10 FOR UPDATE SKIP LOCKED
     )
     UPDATE notifications.delivery d SET lease=gen_random_uuid(),
         next_attempt_at=now()+interval '5 minutes', attempts=attempts+1
     FROM due WHERE d.id=due.id
     RETURNING d.id,d.kind,d.recipient_id AS "recipientId",d.expires_at AS "expiresAt",d.attempts,d.lease`);
    const outcomes = await Promise.allSettled(
      rows.map((job) => deliver(job, services)),
    );
    if (outcomes.some((result) => result.status === "rejected"))
      throw new Error("Cannot persist delivery outcome");
    return rows.length;
  };
}

export function startWorker(batch: () => Promise<number>) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let running: Promise<void>;
  function tick() {
    running = batch()
      .catch(() => {
        console.error("[notifications] Failed to process queue");
        return 0;
      })
      .then((count) => {
        if (!stopped) timer = setTimeout(tick, count === 10 ? 0 : 3000);
      });
  }
  tick();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
  };
}
