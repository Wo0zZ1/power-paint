import type {
  NotebookPage as PrismaNotebookPage,
  PageVersion as PrismaPageVersion,
} from "@power-paint/db";
import { z } from "zod";

const pageTitleSchema = z
  .string()
  .max(100, "notebook.errors.page_title_too_long");
const operationIdSchema = z.uuid("notebook.errors.invalid_operation_id");

export const createNotebookPageSchema = z.object({
  parentId: z.uuid().nullable().optional(),
  title: pageTitleSchema,
  clientPageId: z.uuid().optional(),
  operationId: operationIdSchema,
});

export type CreateNotebookPageData = z.infer<typeof createNotebookPageSchema>;

export const updateNotebookPageSchema = z.object({
  parentId: z.uuid().nullable().optional(),
  title: pageTitleSchema.optional(),
  expectedRevision: z.number().int().min(1),
  operationId: operationIdSchema,
}).refine(data=>data.title!==undefined || data.parentId!==undefined, "Expected title or parentId");

export type UpdateNotebookPageData = z.infer<typeof updateNotebookPageSchema>;

export const notebookPageMutationSchema = z.object({
  expectedRevision: z.number().int().min(1),
  operationId: operationIdSchema,
});

export type NotebookPageMutation = z.infer<typeof notebookPageMutationSchema>;

export const reorderNotebookPagesSchema = z.object({
  operationId: operationIdSchema,
  pages: z.array(
    z.object({
      id: z.uuid(),
      position: z.number(),
      expectedRevision: z.number().int().min(1),
    }),
  ),
});

export type ReorderNotebookPagesData = z.infer<
  typeof reorderNotebookPagesSchema
>;
export type NotebookPage = Omit<PrismaNotebookPage, "parentId"> & { parentId?: string | null };

export const recoverNotebookPageSchema = createNotebookPageSchema.extend({
  clientPageId: z.uuid(),
  state: z
    .string()
    .max(44_000_000)
    .regex(
      /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/,
      "notebook.errors.invalid_recovery_state",
    ),
});

export type RecoverNotebookPageData = z.infer<typeof recoverNotebookPageSchema>;

export const createNamedPageVersionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .refine((name) => !name.includes("\0")),
});

export type CreateNamedPageVersionData = z.infer<
  typeof createNamedPageVersionSchema
>;

export const restorePageVersionSchema = notebookPageMutationSchema.pick({
  expectedRevision: true,
});

export type RestorePageVersionData = z.infer<typeof restorePageVersionSchema>;

export type PageVersion = Omit<PrismaPageVersion, "state">;

export interface PageVersionPreview {
  version: PageVersion;
  text: string;
  content?: string;
  diffText?: string;
}

export interface PageVersionRestoreResult {
  page: NotebookPage;
  version: PageVersion;
}
