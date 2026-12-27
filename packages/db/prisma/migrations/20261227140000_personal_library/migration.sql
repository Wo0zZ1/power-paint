CREATE TABLE "users"."library_entry" (
  "user_id" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('board', 'notebook')),
  "resource_id" TEXT NOT NULL,
  "favorite" BOOLEAN NOT NULL DEFAULT false,
  "pinned" BOOLEAN NOT NULL DEFAULT false,
  "saved_at" TIMESTAMP(3),
  "opened_at" TIMESTAMP(3),
  CONSTRAINT "library_entry_pkey" PRIMARY KEY ("user_id", "kind", "resource_id"),
  CHECK (NOT "pinned" OR "favorite")
);
CREATE INDEX "library_entry_user_id_opened_at_idx" ON "users"."library_entry" ("user_id", "opened_at");
