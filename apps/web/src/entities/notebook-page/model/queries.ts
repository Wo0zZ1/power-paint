import { useQuery } from "@tanstack/react-query";

import { NOTEBOOK_PAGES_QUERY_KEY } from "@/shared/constants";

import { NotebookPagesApi } from "./api";

export const getNotebookPagesQueryKey = ({
  notebookId,
  actorId,
}: {
  notebookId: string;
  actorId: string | null;
}) => [NOTEBOOK_PAGES_QUERY_KEY, { notebookId, actorId }] as const;

export const useNotebookPagesQuery = (
  notebookId: string,
  actorId: string | null = null,
) =>
  useQuery({
    queryKey: getNotebookPagesQueryKey({ notebookId, actorId }),
    queryFn: () => NotebookPagesApi.getAll({ notebookId }),
  });

export const useAttachmentUrlQuery = ({
  pageId,
  attachmentId,
}: {
  pageId: string;
  attachmentId: string;
}) =>
  useQuery({
    queryKey: [NOTEBOOK_PAGES_QUERY_KEY, "attachment", pageId, attachmentId],
    queryFn: () => NotebookPagesApi.getAttachmentUrl({ pageId, attachmentId }),
  });

export const usePageVersionsQuery = (pageId: string, enabled = true) =>
  useQuery({
    queryKey: [NOTEBOOK_PAGES_QUERY_KEY, "versions", pageId],
    queryFn: () => NotebookPagesApi.getVersions({ pageId }),
    enabled,
  });

export const usePageVersionPreviewQuery = (
  pageId: string,
  versionId: string | null,
) =>
  useQuery({
    queryKey: [NOTEBOOK_PAGES_QUERY_KEY, "version", pageId, versionId],
    queryFn: () =>
      NotebookPagesApi.getVersionPreview({ pageId, versionId: versionId! }),
    enabled: versionId !== null,
  });

export const useNotebookPageQuery = (pageId: string) =>
  useQuery({
    queryKey: [NOTEBOOK_PAGES_QUERY_KEY, { pageId }],
    queryFn: () => NotebookPagesApi.getOne({ pageId }),
  });
