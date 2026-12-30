export const boardsKeys = {
  all: ["boards"] as const,
  workspace: (workspaceId?: string) =>
    [...boardsKeys.all, "workspace", workspaceId ?? null] as const,
  list: ({
    workspaceId,
    userId,
    limit,
  }: {
    workspaceId?: string;
    userId?: string;
    limit?: number;
  }) => [...boardsKeys.workspace(workspaceId), { userId, limit }] as const,
  detail: (id: string) => [...boardsKeys.all, "detail", id] as const,
};
