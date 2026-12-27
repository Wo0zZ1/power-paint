CREATE TABLE "notebooks"."attachment" (
  "id" TEXT NOT NULL,
  "page_id" TEXT NOT NULL,
  "provider_file_key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "uploaded_by" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attachment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "attachment_page_id_created_at_idx" ON "notebooks"."attachment"("page_id", "created_at");

ALTER TABLE "notebooks"."attachment"
ADD CONSTRAINT "attachment_page_id_fkey" FOREIGN KEY ("page_id")
REFERENCES "notebooks"."notebook_page"("id") ON DELETE CASCADE ON UPDATE CASCADE;
