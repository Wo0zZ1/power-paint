import type { NotebooksQuery } from "@power-paint/contracts";

export const notebooksKeys = {
  all: ["notebooks"] as const,
  list: ({ workspaceId, limit }: NotebooksQuery) =>
    [...notebooksKeys.all, "list", { workspaceId, limit }] as const,
  detail: (id: string, actorId: string | null) =>
    [...notebooksKeys.all, "detail", id, actorId] as const,
};
