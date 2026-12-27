import type {
  CreateNotebookData,
  NotebooksQuery,
  NotebookWithAccess,
  UpdateNotebookData,
} from "@power-paint/contracts";

import { GET_BASE_API_URL, fetchInitWithCookies } from "@/shared/api";

const url = GET_BASE_API_URL() + "/notebooks";

const fetchNotebooks = async ({
  cookieString,
  ...query
}: NotebooksQuery & { cookieString?: string } = {}): Promise<
  NotebookWithAccess[]
> => {
  const params = new URLSearchParams();
  if (query.workspaceId) params.set("workspaceId", query.workspaceId);
  if (query.limit) params.set("limit", String(query.limit));
  const response = await fetch(
    `${url}?${params}`,
    fetchInitWithCookies({ cookieString }),
  );
  if (!response.ok) throw new Error("Failed to fetch notebooks");
  return response.json();
};

const fetchNotebook = async ({
  notebookId,
  cookieString,
}: {
  notebookId: string;
  cookieString?: string;
}): Promise<NotebookWithAccess> => {
  const response = await fetch(
    `${url}/${notebookId}`,
    fetchInitWithCookies({ cookieString }),
  );
  if (!response.ok) throw new Error("Failed to fetch notebook");
  return response.json();
};

const createNotebook = async (
  data: CreateNotebookData,
): Promise<NotebookWithAccess> => {
  const response = await fetch(url, {
    ...fetchInitWithCookies(),
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create notebook");
  return response.json();
};

const updateNotebook = async ({
  notebookId,
  data,
}: {
  notebookId: string;
  data: UpdateNotebookData;
}): Promise<NotebookWithAccess> => {
  const response = await fetch(`${url}/${notebookId}`, {
    ...fetchInitWithCookies(),
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update notebook");
  return response.json();
};

const removeNotebook = async ({
  notebookId,
}: {
  notebookId: string;
}): Promise<NotebookWithAccess> => {
  const response = await fetch(`${url}/${notebookId}`, {
    ...fetchInitWithCookies(),
    method: "DELETE",
  });
  if (!response.ok) throw new Error("Failed to delete notebook");
  return response.json();
};

export const NotebooksApi = {
  getAll: fetchNotebooks,
  getOne: fetchNotebook,
  createOne: createNotebook,
  updateOne: updateNotebook,
  removeOne: removeNotebook,
};
