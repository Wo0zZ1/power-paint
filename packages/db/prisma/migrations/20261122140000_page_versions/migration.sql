CREATE TYPE "notebooks"."PageVersionType" AS ENUM ('automatic', 'named');

CREATE TABLE "notebooks"."page_version" (
    "id" TEXT NOT NULL,
    "page_id" TEXT NOT NULL,
    "type" "notebooks"."PageVersionType" NOT NULL,
    "name" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" BYTEA NOT NULL,

    CONSTRAINT "page_version_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "page_version_name_check" CHECK (
        ("type" = 'automatic' AND "name" IS NULL) OR
        ("type" = 'named' AND "name" IS NOT NULL AND length(btrim("name")) > 0)
    ),
    CONSTRAINT "page_version_page_id_fkey" FOREIGN KEY ("page_id")
        REFERENCES "notebooks"."notebook_page"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "page_version_page_id_created_at_id_idx"
    ON "notebooks"."page_version"("page_id", "created_at", "id");

CREATE INDEX "page_version_type_created_at_idx"
    ON "notebooks"."page_version"("type", "created_at");
