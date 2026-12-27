-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "notebooks";

-- CreateEnum
CREATE TYPE "notebooks"."NotebookAccessLevel" AS ENUM ('private', 'public_view', 'public_edit');

-- CreateEnum
CREATE TYPE "notebooks"."NotebookMemberRole" AS ENUM ('viewer', 'editor', 'admin');

-- CreateTable
CREATE TABLE "notebooks"."notebook" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "access_level" "notebooks"."NotebookAccessLevel" NOT NULL DEFAULT 'private',
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notebook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notebooks"."notebook_member" (
    "notebook_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "notebooks"."NotebookMemberRole" NOT NULL,

    CONSTRAINT "notebook_member_pkey" PRIMARY KEY ("notebook_id", "user_id")
);

-- CreateIndex
CREATE INDEX "notebook_workspace_id_idx" ON "notebooks"."notebook"("workspace_id");

-- AddForeignKey
ALTER TABLE "notebooks"."notebook_member"
    ADD CONSTRAINT "notebook_member_notebook_id_fkey"
    FOREIGN KEY ("notebook_id") REFERENCES "notebooks"."notebook"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
