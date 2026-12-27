-- CreateTable
CREATE TABLE "notebooks"."notebook_page" (
    "id" TEXT NOT NULL,
    "notebook_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "position" DOUBLE PRECISION NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "notebook_page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notebooks"."notebook_page_operation" (
    "operation_id" TEXT NOT NULL,
    "notebook_id" TEXT NOT NULL,
    "page_id" TEXT,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notebook_page_operation_pkey" PRIMARY KEY ("operation_id")
);

-- CreateIndex
CREATE INDEX "notebook_page_notebook_id_position_idx"
    ON "notebooks"."notebook_page"("notebook_id", "position");

-- AddForeignKey
ALTER TABLE "notebooks"."notebook_page"
    ADD CONSTRAINT "notebook_page_notebook_id_fkey"
    FOREIGN KEY ("notebook_id") REFERENCES "notebooks"."notebook"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notebooks"."notebook_page_operation"
    ADD CONSTRAINT "notebook_page_operation_notebook_id_fkey"
    FOREIGN KEY ("notebook_id") REFERENCES "notebooks"."notebook"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notebooks"."notebook_page_operation"
    ADD CONSTRAINT "notebook_page_operation_page_id_fkey"
    FOREIGN KEY ("page_id") REFERENCES "notebooks"."notebook_page"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
