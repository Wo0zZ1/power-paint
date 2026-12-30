import { useQuery } from "@tanstack/react-query";

import { NotebookPagesApi } from "./api";
import { notebookPagesKeys } from "./queryKeys";

export const useNotebookPagesQuery = (
  notebookId: string,
  actorId: string | null = null,
) =>
  useQuery({
    queryKey: notebookPagesKeys.list({ notebookId, actorId }),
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
    queryKey: notebookPagesKeys.attachment(pageId, attachmentId),
    queryFn: () => NotebookPagesApi.getAttachmentUrl({ pageId, attachmentId }),
  });

export const usePageVersionsQuery = (pageId: string, enabled = true) =>
  useQuery({
    queryKey: notebookPagesKeys.versions(pageId),
    queryFn: () => NotebookPagesApi.getVersions({ pageId }),
    enabled,
  });

export const usePageVersionPreviewQuery = (
  pageId: string,
  versionId: string | null,
) =>
  useQuery({
    queryKey: notebookPagesKeys.preview(pageId, versionId),
    queryFn: () =>
      NotebookPagesApi.getVersionPreview({ pageId, versionId: versionId! }),
    enabled: versionId !== null,
  });

export const useNotebookPageQuery = (pageId: string) =>
  useQuery({
    queryKey: notebookPagesKeys.detail(pageId),
    queryFn: () => NotebookPagesApi.getOne({ pageId }),
  });

export function useDeletedPagesQuery(
  notebookId: string,
  actorId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: notebookPagesKeys.deleted({ notebookId, actorId }),
    queryFn: () => NotebookPagesApi.deleted(notebookId),
    enabled,
    gcTime: 0,
    retry: false,
  });
}
