CREATE TABLE "notebooks"."comment_notification" (
    "id" TEXT PRIMARY KEY,
    "page_id" TEXT NOT NULL REFERENCES "notebooks"."notebook_page"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "thread_id" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "recipient_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('mention','reply')),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "read_at" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "comment_notification_page_id_message_id_recipient_id_key" ON "notebooks"."comment_notification" ("page_id", "message_id", "recipient_id");
CREATE INDEX "comment_notification_recipient_id_created_at_idx" ON "notebooks"."comment_notification" ("recipient_id", "created_at");
