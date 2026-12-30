CREATE TYPE "boards"."WorkspaceActivityKind" AS ENUM (
    'created', 'renamed', 'access_changed', 'owner_changed', 'members_changed'
);

CREATE TABLE "boards"."workspace_activity" (
    "id" TEXT PRIMARY KEY,
    "workspace_id" TEXT NOT NULL REFERENCES "boards"."workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "actor_id" TEXT NOT NULL,
    "kind" "boards"."WorkspaceActivityKind" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "workspace_activity_workspace_id_created_at_id_idx"
    ON "boards"."workspace_activity"("workspace_id", "created_at", "id");

CREATE INDEX "workspace_activity_created_at_idx" ON "boards"."workspace_activity"("created_at");
