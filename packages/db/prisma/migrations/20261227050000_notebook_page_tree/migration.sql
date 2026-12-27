ALTER TABLE "notebooks"."notebook_page"
    ADD COLUMN "parent_id" TEXT,
    ADD CONSTRAINT "notebook_page_parent_id_fkey" FOREIGN KEY ("parent_id")
      REFERENCES "notebooks"."notebook_page"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "notebook_page_not_own_parent" CHECK ("parent_id" <> "id");
CREATE INDEX "notebook_page_parent_id_idx" ON "notebooks"."notebook_page"("parent_id");
