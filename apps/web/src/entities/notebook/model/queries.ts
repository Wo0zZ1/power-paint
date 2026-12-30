import type { NotebooksQuery } from "@power-paint/contracts";
import { useQuery } from "@tanstack/react-query";

import { NotebooksApi } from "./api";
import { notebooksKeys } from "./queryKeys";

export const useGetNotebooksQuery = (query: NotebooksQuery = {}) =>
  useQuery({
    queryKey: notebooksKeys.list(query),
    queryFn: () => NotebooksApi.getAll(query),
  });

export const useGetNotebookQuery = ({
  notebookId,
  actorId = null,
}: {
  notebookId: string;
  actorId?: string | null;
}) =>
  useQuery({
    queryKey: notebooksKeys.detail(notebookId, actorId),
    queryFn: () => NotebooksApi.getOne({ notebookId }),
  });
