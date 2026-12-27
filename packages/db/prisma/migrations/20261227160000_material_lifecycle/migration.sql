CREATE TABLE "boards"."board_trash" (
  resource_id TEXT PRIMARY KEY REFERENCES "boards"."board"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  deleted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "boards"."board_invitation" (
  id TEXT PRIMARY KEY,
  resource_id TEXT NOT NULL REFERENCES "boards"."board"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  sender_id TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(resource_id, recipient_id)
);
CREATE INDEX "board_invitation_recipient_id_idx" ON "boards"."board_invitation"(recipient_id);
CREATE INDEX "board_invitation_sender_id_idx" ON "boards"."board_invitation"(sender_id);
CREATE TABLE "notebooks"."notebook_trash" (
  resource_id TEXT PRIMARY KEY REFERENCES "notebooks"."notebook"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  deleted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "notebooks"."notebook_invitation" (
  id TEXT PRIMARY KEY,
  resource_id TEXT NOT NULL REFERENCES "notebooks"."notebook"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  sender_id TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(resource_id, recipient_id)
);
CREATE INDEX "notebook_invitation_recipient_id_idx" ON "notebooks"."notebook_invitation"(recipient_id);
CREATE INDEX "notebook_invitation_sender_id_idx" ON "notebooks"."notebook_invitation"(sender_id);
