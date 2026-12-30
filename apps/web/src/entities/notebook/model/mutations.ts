import { useMutation, useQueryClient } from "@tanstack/react-query";

import { dashboardKeys, workspacesKeys } from "@/shared/api/queryKeys";

import { NotebooksApi } from "./api";
import { notebooksKeys } from "./queryKeys";

export const useCreateNotebookMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: NotebooksApi.createOne,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
        queryClient.invalidateQueries({ queryKey: notebooksKeys.all }),
      ]),
    onError: (error) => console.error("Error creating notebook:", error),
  });
};

export const useUpdateNotebookMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: NotebooksApi.updateOne,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      queryClient.invalidateQueries({ queryKey: notebooksKeys.all });
      queryClient.invalidateQueries({ queryKey: workspacesKeys.all });
    },
    onError: (error) => console.error("Error updating notebook:", error),
  });
};

export const useDeleteNotebookMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: NotebooksApi.removeOne,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      queryClient.invalidateQueries({ queryKey: notebooksKeys.all });
      queryClient.invalidateQueries({ queryKey: workspacesKeys.all });
    },
    onError: (error) => console.error("Error deleting notebook:", error),
  });
};
