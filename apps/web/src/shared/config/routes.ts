export const ROUTES = {
  ROOT: "/",
  PROFILE: (uuid?: string) => `/profiles/${uuid}` as const,
  SETTINGS: "/settings",
  BOARD: (boardId: string) => `/boards/${boardId}` as const,
  NOTEBOOK: (notebookId: string, pageId?: string) =>
    `/notebooks/${notebookId}${pageId ? `?page=${pageId}` : ""}` as const,
  DASHBOARD: {
    ROOT: "/dashboard",
    WORKSPACES: `/dashboard/workspaces`,
    WORKSPACE: (workspaceId: string) =>
      `/dashboard/workspaces/${workspaceId}` as const,
    BOARDS: (workspaceId: string) =>
      `/dashboard/workspaces/${workspaceId}/boards` as const,
  },
  SIGNIN: "/signin",
  SIGNUP: "/signup",
  RESET_PASSWORD: "/reset-password",
  NOT_FOUND: "/404",
} as const;
