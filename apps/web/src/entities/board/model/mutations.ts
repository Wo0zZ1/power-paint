import { useMutation, useQueryClient } from "@tanstack/react-query";

import { dashboardKeys, workspacesKeys } from "@/shared/api/queryKeys";
import type { BoardWithAccess } from "@/shared/types";

import { BoardsApi } from "./api";
import { boardsKeys } from "./queryKeys";

// Список досок области лежит в кэше в нескольких вариантах - полный для
// сетки и с лимитом для карусели, - поэтому правятся все по префиксу ключа.
export const useCreateBoardMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: BoardsApi.createOne,

    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      queryClient.setQueriesData(
        { queryKey: boardsKeys.workspace(data.board.workspaceId) },
        (oldData?: BoardWithAccess[]) => [data, ...(oldData ?? [])],
      );

      queryClient.invalidateQueries({
        queryKey: workspacesKeys.detail(data.board.workspaceId),
      });
    },

    onError: (error, variables) => {
      console.error("Error creating board:", error, variables);
    },
  });
};

export const useUpdateBoardMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: BoardsApi.updateOne,

    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      queryClient.setQueryData(boardsKeys.detail(data.board.id), () => data);

      queryClient.setQueriesData(
        { queryKey: boardsKeys.workspace(data.board.workspaceId) },
        (oldData?: BoardWithAccess[]) =>
          (oldData ?? []).map((w) => (w.board.id === data.board.id ? data : w)),
      );

      queryClient.invalidateQueries({
        queryKey: workspacesKeys.detail(data.board.workspaceId),
      });
    },

    onError: (error, variables) => {
      console.error("Error updating board:", error, variables);
    },
  });
};

export const useDeleteBoardMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: BoardsApi.removeOne,

    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      queryClient.setQueriesData(
        { queryKey: boardsKeys.workspace(data.board.workspaceId) },
        (oldData?: BoardWithAccess[]) =>
          (oldData ?? []).filter((w) => w.board.id !== data.board.id),
      );

      queryClient.invalidateQueries({
        queryKey: workspacesKeys.detail(data.board.workspaceId),
      });
    },

    onError: (error, variables) => {
      console.error("Error deleting board:", error, variables);
    },
  });
};
