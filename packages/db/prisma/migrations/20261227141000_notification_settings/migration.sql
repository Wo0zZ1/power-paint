CREATE TABLE "notebooks"."notification_settings" (
  "user_id" TEXT PRIMARY KEY,
  "mentions" BOOLEAN NOT NULL DEFAULT true,
  "replies" BOOLEAN NOT NULL DEFAULT true
);
