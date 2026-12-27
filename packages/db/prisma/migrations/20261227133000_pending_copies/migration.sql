ALTER TABLE "collab"."yjs_documents" ADD COLUMN "copy_check_at" TIMESTAMPTZ(6);
CREATE INDEX "yjs_documents_copy_check_at_idx" ON "collab"."yjs_documents"("copy_check_at");
