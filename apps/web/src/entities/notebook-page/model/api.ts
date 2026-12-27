import type {
  AccessRole,
  Attachment,
  CreateAttachmentData,
  CreateNotebookPageData,
  CreateNamedPageVersionData,
  NotebookPage,
  PageVersion,
  PageVersionPreview,
  PageVersionRestoreResult,
  RecoverNotebookPageData,
  NotebookPageMutation,
  ReorderNotebookPagesData,
  UpdateNotebookPageData,
} from "@power-paint/contracts";

import { GET_BASE_API_URL, fetchInitWithCookies } from "@/shared/api";

const notebooksUrl = GET_BASE_API_URL() + "/notebooks";
const pagesUrl = GET_BASE_API_URL() + "/notebook-pages";

const jsonRequest = (method: string, data: unknown): RequestInit => ({
  ...fetchInitWithCookies(),
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

export class NotebookPageRequestError extends Error {
  constructor(readonly status: number) {
    super(`Notebook page request failed with ${status}`);
  }
}

export class NotebookPageConflictError extends Error {
  readonly status = 409;
  readonly code = "REVISION_CONFLICT";

  constructor(readonly page: NotebookPage) {
    super("Notebook page revision conflict");
  }
}

const request = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(url, init);
  if (!response.ok) {
    if (response.status === 409) {
      const body = (await response.json()) as {
        code?: string;
        page?: NotebookPage;
      };
      if (body.code === "REVISION_CONFLICT" && body.page)
        throw new NotebookPageConflictError(body.page);
    }
    throw new NotebookPageRequestError(response.status);
  }
  return response.json();
};

const fetchPages = async ({
  notebookId,
  cookieString,
}: {
  notebookId: string;
  cookieString?: string;
}): Promise<NotebookPage[]> =>
  request(
    `${notebooksUrl}/${notebookId}/pages`,
    fetchInitWithCookies({ cookieString }),
  );

const fetchPage = async ({
  pageId,
  cookieString,
}: {
  pageId: string;
  cookieString?: string;
}): Promise<{ page: NotebookPage; accessRole: AccessRole }> =>
  request(`${pagesUrl}/${pageId}`, fetchInitWithCookies({ cookieString }));

const createPage = async ({
  notebookId,
  data,
}: {
  notebookId: string;
  data: CreateNotebookPageData;
}): Promise<NotebookPage> =>
  request(`${notebooksUrl}/${notebookId}/pages`, jsonRequest("POST", data));

const updatePage = async ({
  pageId,
  data,
}: {
  pageId: string;
  data: UpdateNotebookPageData;
}): Promise<NotebookPage> =>
  request(`${pagesUrl}/${pageId}`, jsonRequest("PATCH", data));

const removePage = async ({
  pageId,
  data,
}: {
  pageId: string;
  data: NotebookPageMutation;
}): Promise<NotebookPage> =>
  request(`${pagesUrl}/${pageId}`, jsonRequest("DELETE", data));

const restorePage = async ({
  pageId,
  data,
}: {
  pageId: string;
  data: NotebookPageMutation;
}): Promise<NotebookPage> =>
  request(`${pagesUrl}/${pageId}/restore`, jsonRequest("POST", data));

const reorderPages = async ({
  notebookId,
  data,
}: {
  notebookId: string;
  data: ReorderNotebookPagesData;
}): Promise<NotebookPage[]> =>
  request(
    `${notebooksUrl}/${notebookId}/pages/reorder`,
    jsonRequest("POST", data),
  );

const createAttachment = async ({
  pageId,
  data,
}: {
  pageId: string;
  data: CreateAttachmentData;
}): Promise<Attachment> =>
  request(`${pagesUrl}/${pageId}/attachments`, jsonRequest("POST", data));

const getAttachmentUrl = async ({
  pageId,
  attachmentId,
}: {
  pageId: string;
  attachmentId: string;
}): Promise<{ url: string }> =>
  request(`${pagesUrl}/${pageId}/attachments/${attachmentId}/url`);

const getVersions = async ({
  pageId,
}: {
  pageId: string;
}): Promise<PageVersion[]> => request(`${pagesUrl}/${pageId}/versions`);

const createVersion = async ({
  pageId,
  data,
}: {
  pageId: string;
  data: CreateNamedPageVersionData;
}): Promise<PageVersion> =>
  request(`${pagesUrl}/${pageId}/versions`, jsonRequest("POST", data));

const getVersionPreview = async ({
  pageId,
  versionId,
}: {
  pageId: string;
  versionId: string;
}): Promise<PageVersionPreview> =>
  request(`${pagesUrl}/${pageId}/versions/${versionId}`);

const restoreVersion = async ({
  pageId,
  versionId,
  data,
}: {
  pageId: string;
  versionId: string;
  data: { expectedRevision: number };
}): Promise<PageVersionRestoreResult> =>
  request(
    `${pagesUrl}/${pageId}/versions/${versionId}/restore`,
    jsonRequest("POST", data),
  );

const recoverCopy = async ({
  pageId,
  data,
}: {
  pageId: string;
  data: RecoverNotebookPageData;
}): Promise<NotebookPage> =>
  request(`${pagesUrl}/${pageId}/recovery-copy`, jsonRequest("POST", data));

export const NotebookPagesApi = {
  deleted: (notebookId: string) =>
    request<NotebookPage[]>(`${notebooksUrl}/${notebookId}/pages/deleted`, {
      ...fetchInitWithCookies(),
      cache: "no-store",
    }),
  getAll: fetchPages,
  getOne: fetchPage,
  createOne: createPage,
  updateOne: updatePage,
  removeOne: removePage,
  restoreOne: restorePage,
  reorder: reorderPages,
  createAttachment,
  getAttachmentUrl,
  getVersions,
  createVersion,
  getVersionPreview,
  restoreVersion,
  recoverCopy,
};
