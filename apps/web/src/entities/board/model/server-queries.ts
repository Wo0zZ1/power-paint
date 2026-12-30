import { queryOptions } from "@tanstack/react-query";

import { BoardsApi } from "./api";
import { boardsKeys } from "./queryKeys";

export const getBoardsQueryOption = ({
  userId,
  workspaceId,
  limit,
  cookieString,
}: {
  userId?: string;
  workspaceId?: string;
  limit?: number;
  cookieString: string;
}) => {
  return queryOptions({
    queryKey: boardsKeys.list({ workspaceId, userId, limit }),
    queryFn: () =>
      BoardsApi.getAll({ userId, workspaceId, limit, cookieString }),
  });
};

export const getBoardQueryOption = ({
  boardId,
  cookieString,
  forwardedFor,
}: {
  boardId: string;
  cookieString: string;
  forwardedFor: string | null;
}) => {
  return queryOptions({
    queryKey: boardsKeys.detail(boardId),
    queryFn: () => BoardsApi.getOne({ boardId, cookieString, forwardedFor }),
  });
};
