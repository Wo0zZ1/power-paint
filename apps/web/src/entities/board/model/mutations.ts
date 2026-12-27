import { useMutation, useQueryClient } from "@tanstack/react-query";

import { BOARDS_QUERY_KEY, WORKSPACES_QUERY_KEY } from "@/shared/constants";
import { DASHBOARD_QUERY_KEY } from "@/shared/constants/queryKeys";
import type { BoardWithAccess } from "@/shared/types";

import { BoardsApi } from "./api";

// Список досок области лежит в кэше в нескольких вариантах - полный для
// сетки и с лимитом для карусели, - поэтому правятся все по префиксу ключа.
export const useCreateBoardMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: BoardsApi.createOne,

    onSuccess: (data) => {
      void queryClient.invalidateQueries({queryKey:[DASHBOARD_QUERY_KEY]});
      queryClient.setQueriesData(
        { queryKey: [BOARDS_QUERY_KEY, `workspace-${data.board.workspaceId}`] },
        (oldData?: BoardWithAccess[]) => [data, ...(oldData ?? [])],
      );

      queryClient.invalidateQueries({
        queryKey: [WORKSPACES_QUERY_KEY, data.board.workspaceId],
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
      void queryClient.invalidateQueries({queryKey:[DASHBOARD_QUERY_KEY]});
      queryClient.setQueryData(
        [BOARDS_QUERY_KEY, `board-${data.board.id}`],
        () => data,
      );

      queryClient.setQueriesData(
        { queryKey: [BOARDS_QUERY_KEY, `workspace-${data.board.workspaceId}`] },
        (oldData?: BoardWithAccess[]) =>
          (oldData ?? []).map((w) => (w.board.id === data.board.id ? data : w)),
      );

      queryClient.invalidateQueries({
        queryKey: [WORKSPACES_QUERY_KEY, data.board.workspaceId],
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
      void queryClient.invalidateQueries({queryKey:[DASHBOARD_QUERY_KEY]});
      queryClient.setQueriesData(
        { queryKey: [BOARDS_QUERY_KEY, `workspace-${data.board.workspaceId}`] },
        (oldData?: BoardWithAccess[]) =>
          (oldData ?? []).filter((w) => w.board.id !== data.board.id),
      );

      queryClient.invalidateQueries({
        queryKey: [WORKSPACES_QUERY_KEY, data.board.workspaceId],
      });
    },

    onError: (error, variables) => {
      console.error("Error deleting board:", error, variables);
    },
  });
};
