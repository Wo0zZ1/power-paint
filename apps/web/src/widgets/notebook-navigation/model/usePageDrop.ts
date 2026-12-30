import type { NotebookPage } from "@power-paint/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { useOnlineStatus } from "@/shared/lib/hooks";

import {
  useReorderNotebookPagesMutation,
  useUpdateNotebookPageMutation,
} from "@/entities/notebook-page";
import {
  renameOfflineNotebookPage,
  reorderOfflineNotebookPages,
} from "@/entities/notebook-page/model/offline/offlineActions";
import { notebookPagesKeys } from "@/entities/notebook-page/model/queryKeys";

import { planPageDrop, type PageDropTarget } from "./pageDrop";

export function usePageDrop({
  pages,
  actorId,
}: {
  pages: NotebookPage[];
  actorId?: string | null;
}) {
  const online = useOnlineStatus();
  const queryClient = useQueryClient();
  const rename = useUpdateNotebookPageMutation();
  const reorder = useReorderNotebookPagesMutation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const busyRef = useRef(false);

  async function dropPage(
    draggedId: string,
    target: PageDropTarget,
  ): Promise<boolean> {
    if (busyRef.current) return false;
    const plan = planPageDrop(pages, draggedId, target);
    if (!plan) return true;
    const dragged = pages.find((page) => page.id === draggedId)!;
    busyRef.current = true;
    setBusy(true);
    setError(false);
    try {
      if (!online) {
        if (!actorId) throw new Error("An account is required");
        if (plan.parentChanged)
          await renameOfflineNotebookPage({
            page: dragged,
            parentId: plan.parentId,
            actorId,
          });
        if (plan.orderChanged)
          await reorderOfflineNotebookPages({
            notebookId: dragged.notebookId,
            pages: plan.ordered,
            actorId,
          });
        return true;
      }

      let movedRevision = dragged.revision;
      if (plan.parentChanged) {
        const updated = await rename.mutateAsync({
          pageId: dragged.id,
          data: {
            parentId: plan.parentId,
            expectedRevision: dragged.revision,
            operationId: crypto.randomUUID(),
          },
        });
        movedRevision = updated.revision;
      }
      if (plan.orderChanged)
        await reorder.mutateAsync({
          notebookId: dragged.notebookId,
          data: {
            operationId: crypto.randomUUID(),
            pages: plan.ordered.map((item, index) => ({
              id: item.id,
              position: index + 1,
              expectedRevision:
                item.id === dragged.id ? movedRevision : item.revision,
            })),
          },
        });
      return true;
    } catch (dropError) {
      console.error("Notebook page drop failed:", dropError);
      void queryClient.invalidateQueries({
        queryKey: notebookPagesKeys.all,
      });
      setError(true);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return { dropPage, busy, error };
}
