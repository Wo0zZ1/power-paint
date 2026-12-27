"use client";

import { useCallback, useState } from "react";

import { NotebookPageConflictError } from "@/entities/notebook-page/model/api";
import { useRestoreNotebookVersionMutation } from "@/entities/notebook-page/model/mutations";

export const useRestoreNotebookVersion = ({
  pageId,
  versionId,
  revision,
  online,
}: {
  pageId: string;
  versionId: string;
  revision: number;
  online: boolean;
}) => {
  const mutation = useRestoreNotebookVersionMutation();
  const [error, setError] = useState<"offline" | "conflict" | "unknown" | null>(
    null,
  );
  const [latestRevision, setLatestRevision] = useState<number | null>(null);

  const restore = useCallback(async () => {
    if (!online) {
      setError("offline");
      return false;
    }
    try {
      await mutation.mutateAsync({
        pageId,
        versionId,
        data: { expectedRevision: latestRevision ?? revision },
      });
      setError(null);
      return true;
    } catch (error) {
      if (error instanceof NotebookPageConflictError) {
        setLatestRevision(error.page.revision);
        setError("conflict");
      } else setError("unknown");
      return false;
    }
  }, [latestRevision, mutation, online, pageId, revision, versionId]);

  return { restore, error, latestRevision, isPending: mutation.isPending };
};
