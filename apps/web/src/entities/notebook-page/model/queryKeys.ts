type PageScope = { notebookId: string; actorId: string | null };

export const notebookPagesKeys = {
  all: ["notebook-pages"] as const,
  list: ({ notebookId, actorId }: PageScope) =>
    [...notebookPagesKeys.all, "list", notebookId, actorId] as const,
  detail: (pageId: string) =>
    [...notebookPagesKeys.all, "detail", pageId] as const,
  attachment: (pageId: string, attachmentId: string) =>
    [...notebookPagesKeys.all, "attachment", pageId, attachmentId] as const,
  versions: (pageId: string) =>
    [...notebookPagesKeys.all, "versions", pageId] as const,
  preview: (pageId: string, versionId: string | null) =>
    [...notebookPagesKeys.versions(pageId), "preview", versionId] as const,
  deleted: ({ notebookId, actorId }: PageScope) =>
    ["deleted-pages", notebookId, actorId] as const,
};
