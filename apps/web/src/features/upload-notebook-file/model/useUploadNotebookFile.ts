"use client";

import type { Attachment } from "@power-paint/contracts";
import { generateReactHelpers } from "@uploadthing/react";
import { useCallback, useRef, useState } from "react";

import { NotebookPagesApi } from "@/entities/notebook-page/model/api";

import type { NotebookFileRouter } from "./router";

const { useUploadThing } = generateReactHelpers<NotebookFileRouter>();

export const useUploadNotebookFile = (pageId: string) => {
  const { startUpload } = useUploadThing("notebookFileUploader");
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState(false);
  const lastFileRef = useRef<File | null>(null);

  const upload = useCallback(
    async (
      file: File,
    ): Promise<{ attachment: Attachment; url: string } | undefined> => {
      lastFileRef.current = file;
      setIsUploading(true);
      setError(false);
      try {
        const uploaded = await startUpload([file], { pageId });
        const data = uploaded?.[0]?.serverData;
        if (!data) throw new Error("Upload finished without metadata");
        const attachment = await NotebookPagesApi.createAttachment({
          pageId,
          data,
        });
        const { url } = await NotebookPagesApi.getAttachmentUrl({
          pageId,
          attachmentId: attachment.id,
        });
        return { attachment, url };
      } catch {
        setError(true);
        return undefined;
      } finally {
        setIsUploading(false);
      }
    },
    [pageId, startUpload],
  );

  const retry = useCallback(async () => {
    if (!lastFileRef.current) return;
    return upload(lastFileRef.current);
  }, [upload]);

  return { upload, retry, isUploading, error };
};
