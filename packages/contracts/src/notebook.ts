import type {
  Notebook as PrismaNotebook,
  NotebookMember,
} from "@power-paint/db";
import { z } from "zod";

import type { AccessRole } from "./accessRole";
import { boardsSearchQuerySchema } from "./board";
import type { PublicUser } from "./user";

const notebookNameSchema = z
  .string()
  .min(3, "notebook.errors.name_too_short")
  .max(25, "notebook.errors.name_too_long");

export const notebookAccessLevelSchema = z.enum([
  "private",
  "public_view",
  "public_edit",
]);

export const notebookMemberSchema = z.object({
  userId: z.uuid(),
  role: z.enum(["viewer", "editor", "admin"], {
    error: "notebook.errors.invalid_member_role",
  }),
});

export const createNotebookSchema = z.object({
  name: notebookNameSchema,
  workspaceId: z.uuid("workspace.errors.invalid_id"),
  accessLevel: notebookAccessLevelSchema.optional(),
});

export type CreateNotebookData = z.infer<typeof createNotebookSchema>;

export const updateNotebookSchema = z.object({
  ownerId: z.uuid().optional(),
  name: notebookNameSchema.optional(),
  accessLevel: notebookAccessLevelSchema.optional(),
  members: z
    .array(notebookMemberSchema)
    .refine(
      (members) =>
        new Set(members.map(({ userId }) => userId)).size === members.length,
      "notebook.errors.duplicate_member",
    )
    .optional(),
});

export type UpdateNotebookData = z.infer<typeof updateNotebookSchema>;

export const MAX_NOTEBOOKS_LIMIT = 100;

export const notebooksQuerySchema = z.object({
  workspaceId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(MAX_NOTEBOOKS_LIMIT).optional(),
});

export type NotebooksQuery = z.infer<typeof notebooksQuerySchema>;

export const notebooksSearchQuerySchema = boardsSearchQuerySchema;

export type NotebooksSearchQuery = z.infer<typeof notebooksSearchQuerySchema>;

export type NotebookMemberWithUser = NotebookMember & {
  user: PublicUser;
};

export type Notebook = PrismaNotebook & {
  members: NotebookMemberWithUser[];
};

export interface NotebookWithAccess {
  notebook: Notebook;
  accessRole: AccessRole;
}

export interface NotebooksSearchResponse {
  items: (NotebookWithAccess & { pageCount: number; pageTitles?: string[] })[];
  nextCursor: string | null;
}
