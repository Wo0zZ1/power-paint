"use client";

import { useEffect } from "react";

import { useTheme } from "@/shared/lib/theme";

import { generateBothPreviews } from "../lib";

import { useBoardStore } from "./useBoardStore";

const PREVIEW_INTERVAL_MS = 20_000;

const updatePreview = async (
  boardId: string,
  previewDataUrl: string,
  theme: string,
) => {
  const response = await fetch(`/api/boards/${boardId}/preview`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ previewDataUrl, theme }),
  });
  if (!response.ok)
    throw new Error("Preview upload failed: " + response.status);
};

interface UseBoardPreviewProps {
  boardId: string;
  canEdit?: boolean;
}

export const useBoardPreview = ({
  boardId,
  canEdit = false,
}: UseBoardPreviewProps) => {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (!canEdit) return;

    let dirty = true;
    let uploading = false;
    const unsubscribe = useBoardStore.subscribe((state, previous) => {
      if (
        state.elements !== previous.elements ||
        state.globals !== previous.globals ||
        state.imageRevision !== previous.imageRevision ||
        state.contentLayer !== previous.contentLayer
      )
        dirty = true;
    });

    const sendPreview = async () => {
      if (!dirty || uploading || document.hidden) return;
      const contentLayerRef = useBoardStore.getState().contentLayer;

      if (!contentLayerRef) return;

      const { lightPreview, darkPreview } = generateBothPreviews(
        contentLayerRef,
        resolvedTheme,
      );

      if (!lightPreview || !darkPreview) return;

      dirty = false;
      uploading = true;
      try {
        await updatePreview(boardId, lightPreview, "light");
        await updatePreview(boardId, darkPreview, "dark");
      } catch (error) {
        dirty = true;
        console.error(error);
      } finally {
        uploading = false;
      }
    };

    const intervalId = setInterval(sendPreview, PREVIEW_INTERVAL_MS);

    return () => {
      unsubscribe();
      clearInterval(intervalId);
    };
  }, [boardId, canEdit, resolvedTheme]);
};
