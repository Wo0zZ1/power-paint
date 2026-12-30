import { useQuery } from "@tanstack/react-query";

import { BoardsApi } from "./api";
import { boardsKeys } from "./queryKeys";

export const useGetBoardsQuery = ({
  userId,
  workspaceId,
  limit,
}: {
  userId?: string;
  workspaceId?: string;
  limit?: number;
}) => {
  return useQuery({
    queryKey: boardsKeys.list({ workspaceId, userId, limit }),
    queryFn: () => BoardsApi.getAll({ userId, workspaceId, limit }),
  });
};

export const useGetBoardQuery = ({ boardId }: { boardId: string }) => {
  return useQuery({
    queryKey: boardsKeys.detail(boardId),
    queryFn: () => BoardsApi.getOne({ boardId }),
  });
};
