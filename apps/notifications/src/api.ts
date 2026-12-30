import { notificationPreferencesSchema } from "@power-paint/contracts";
import express, { type ErrorRequestHandler } from "express";
import type { Pool } from "pg";
import { z } from "zod";

import { mountFeed } from "./feed";
import { preferences } from "./preferences";

export function createApp(db: Pool) {
  const app = express();
  app.disable("x-powered-by");
  app.get("/healthz", (_, res) => {
    res.json({ ok: true });
  });
  const router = express.Router();
  router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    const user = z.guid().safeParse(req.get("x-user-id"));
    if (!user.success) {
      res.sendStatus(401);
      return;
    }
    res.locals.actor = user.data;
    next();
  });
  router.get("/preferences", async (_, res) => {
    res.json(await preferences(db, res.locals.actor));
  });
  router.put(
    "/preferences",
    express.json({ limit: "8kb" }),
    async (req, res) => {
      const settings = notificationPreferencesSchema.safeParse(req.body);
      if (!settings.success) {
        res.sendStatus(400);
        return;
      }
      await db.query(
        "INSERT INTO notifications.preference(user_id,settings) VALUES ($1,$2) ON CONFLICT (user_id) DO UPDATE SET settings=excluded.settings",
        [res.locals.actor, settings.data],
      );
      res.json(settings.data);
    },
  );
  mountFeed(router, db);
  app.use("/api/notifications", router);
  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error?.type === "entity.parse.failed") {
      res.sendStatus(400);
      return;
    }
    if (error?.type === "entity.too.large") {
      res.sendStatus(413);
      return;
    }
    console.error("[notifications] Request failed");
    res.sendStatus(503);
  };
  app.use(handleError);
  return app;
}
