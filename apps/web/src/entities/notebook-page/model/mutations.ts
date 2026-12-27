import { useMutation, useQueryClient } from "@tanstack/react-query";

import { NOTEBOOK_PAGES_QUERY_KEY } from "@/shared/constants";

import { NotebookPagesApi } from "./api";

const usePageMutation = <TVariables, TData>(
  mutationFn: (variables: TVariables) => Promise<TData>,
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: [NOTEBOOK_PAGES_QUERY_KEY] }),
    onError: (error) => console.error("Notebook page mutation failed:", error),
  });
};

export const useCreateNotebookPageMutation = () =>
  usePageMutation(NotebookPagesApi.createOne);

export const useUpdateNotebookPageMutation = () =>
  usePageMutation(NotebookPagesApi.updateOne);

export const useDeleteNotebookPageMutation = () =>
  usePageMutation(NotebookPagesApi.removeOne);

export const useRestoreNotebookPageMutation = () =>
  usePageMutation(NotebookPagesApi.restoreOne);

export const useReorderNotebookPagesMutation = () =>
  usePageMutation(NotebookPagesApi.reorder);

export const useCreateNotebookVersionMutation = () =>
  usePageMutation(NotebookPagesApi.createVersion);

export const useRestoreNotebookVersionMutation = () =>
  usePageMutation(NotebookPagesApi.restoreVersion);
