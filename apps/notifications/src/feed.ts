import {
  decodeSearchCursor,
  encodeSearchCursor,
  notificationCategory,
  notificationKinds,
  type NotificationPreferences,
} from "@power-paint/contracts";
import type { Router } from "express";
import type { Pool } from "pg";
import { z } from "zod";

import { preferences } from "./preferences";

const pageSize = 30;
const filterSchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  unread: z.enum(["true", "false"]).optional(),
});

function disabled(settings: NotificationPreferences) {
  const kinds: string[] = notificationKinds.filter((kind) => {
    const category = notificationCategory[kind];
    return category !== null && !settings[category].inApp;
  });
  if (!settings.trash.inApp) kinds.push("board_trash", "notebook_trash");
  return kinds;
}
const visible = `recipient_id=$1 AND visible_at<=now() AND (expires_at IS NULL OR expires_at>now())`;

export function mountFeed(router: Router, db: Pool) {
  router.get("/feed", async (req, res) => {
    const filter = filterSchema.safeParse(req.query);
    if (!filter.success) {
      res.sendStatus(400);
      return;
    }
    const { cursor, unread } = filter.data;
    const after = cursor ? decodeSearchCursor(cursor, "updated") : undefined;
    if (cursor && (!after || !z.guid().safeParse(after.id).success)) {
      res.sendStatus(400);
      return;
    }
    const actor = res.locals.actor;
    const excluded = disabled(await preferences(db, actor));
    const page = await db.query(
      `
     SELECT id,source,source_id AS "sourceId",kind,visible_at AS "createdAt",
            read_at AS "readAt",expires_at AS "expiresAt"
     FROM notifications.delivery
     WHERE ${visible} AND kind<>ALL($2::text[])
       AND ($3::timestamptz IS NULL OR (visible_at,id)<($3::timestamptz,$4::uuid))
       AND (NOT $5::boolean OR read_at IS NULL)
     ORDER BY visible_at DESC,id DESC LIMIT $6`,
      [
        actor,
        excluded,
        after?.value ?? null,
        after?.id ?? null,
        unread === "true",
        pageSize + 1,
      ],
    );
    const counter = await db.query(
      `SELECT count(*)::int AS unread FROM notifications.delivery
      WHERE ${visible} AND kind<>ALL($2::text[]) AND read_at IS NULL`,
      [actor, excluded],
    );
    const items = page.rows.slice(0, pageSize);
    const last = items.at(-1);
    res.json({
      items,
      unread: counter.rows[0].unread,
      nextCursor:
        page.rows.length > pageSize
          ? encodeSearchCursor({
              sort: "updated",
              value: last.createdAt.toISOString(),
              id: last.id,
            })
          : null,
    });
  });
  router.post(["/read-all", "/:id/read"], async (req, res) => {
    const id = req.params.id ?? null;
    if (id !== null && !z.guid().safeParse(id).success) {
      res.sendStatus(400);
      return;
    }
    await db.query(
      `UPDATE notifications.delivery SET read_at=now()
      WHERE ${visible} AND read_at IS NULL AND ($2::uuid IS NULL OR id=$2)`,
      [res.locals.actor, id],
    );
    res.sendStatus(204);
  });
}
