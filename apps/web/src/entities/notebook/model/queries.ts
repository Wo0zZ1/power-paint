import type { NotebooksQuery } from "@power-paint/contracts";
import { useQuery } from "@tanstack/react-query";

import { NOTEBOOKS_QUERY_KEY } from "@/shared/constants";

import { NotebooksApi } from "./api";

export const useGetNotebooksQuery = (query: NotebooksQuery = {}) =>
  useQuery({
    queryKey: [NOTEBOOKS_QUERY_KEY, query],
    queryFn: () => NotebooksApi.getAll(query),
  });

export const useGetNotebookQuery = ({ notebookId, actorId = null }: { notebookId: string; actorId?: string | null }) =>
  useQuery({
    queryKey: [NOTEBOOKS_QUERY_KEY, notebookId, actorId],
    queryFn: () => NotebooksApi.getOne({ notebookId }),
  });
