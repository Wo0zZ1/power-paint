import { useMutation, useQueryClient } from "@tanstack/react-query";

import { NOTEBOOKS_QUERY_KEY, WORKSPACES_QUERY_KEY } from "@/shared/constants";
import { DASHBOARD_QUERY_KEY } from "@/shared/constants/queryKeys";

import { NotebooksApi } from "./api";

export const useCreateNotebookMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: NotebooksApi.createOne,
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({queryKey:[DASHBOARD_QUERY_KEY]}),
      queryClient.invalidateQueries({ queryKey: [NOTEBOOKS_QUERY_KEY] }),
    ]),
    onError: (error) => console.error("Error creating notebook:", error),
  });
};

export const useUpdateNotebookMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: NotebooksApi.updateOne,
    onSuccess: () => {
      void queryClient.invalidateQueries({queryKey:[DASHBOARD_QUERY_KEY]});
      queryClient.invalidateQueries({ queryKey: [NOTEBOOKS_QUERY_KEY] });
      queryClient.invalidateQueries({ queryKey: [WORKSPACES_QUERY_KEY] });
    },
    onError: (error) => console.error("Error updating notebook:", error),
  });
};

export const useDeleteNotebookMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: NotebooksApi.removeOne,
    onSuccess: () => {
      void queryClient.invalidateQueries({queryKey:[DASHBOARD_QUERY_KEY]});
      queryClient.invalidateQueries({ queryKey: [NOTEBOOKS_QUERY_KEY] });
      queryClient.invalidateQueries({ queryKey: [WORKSPACES_QUERY_KEY] });
    },
    onError: (error) => console.error("Error deleting notebook:", error),
  });
};
