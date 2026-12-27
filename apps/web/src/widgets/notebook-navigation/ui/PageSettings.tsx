import type { NotebookPage } from "@power-paint/contracts";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useOnlineStatus } from "@/shared/lib/hooks";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/shared/ui";

import {
  useDeleteNotebookPageMutation,
  useReorderNotebookPagesMutation,
  useUpdateNotebookPageMutation,
} from "@/entities/notebook-page";
import {
  renameOfflineNotebookPage,
  reorderOfflineNotebookPages,
} from "@/entities/notebook-page/model/offline/offlineActions";

import { pageTree } from "../model/pageTree";

export function PageSettings({
  page,
  pages,
  actorId,
  onClose,
  wide,
  onWidthChange,
}: {
  page: NotebookPage;
  pages: NotebookPage[];
  actorId?: string | null;
  onClose(): void;
  wide?: boolean;
  onWidthChange?: (wide: boolean) => void;
}) {
  const t = useTranslations();
  const [parentId, setParentId] = useState<string | null>(
    page.parentId ?? null,
  );
  const moveData = parentId === (page.parentId ?? null) ? {} : { parentId };
  const [title, setTitle] = useState(page.title);
  const [initialTitle] = useState(page.title);
  const titleData =
    title === initialTitle && "parentId" in moveData ? {} : { title };
  const [error, setError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const rename = useUpdateNotebookPageMutation();
  const reorder = useReorderNotebookPagesMutation();
  const remove = useDeleteNotebookPageMutation();
  const online = useOnlineStatus();
  const busy = rename.isPending || reorder.isPending || remove.isPending;
  const siblings = pages.filter(
    (item) => (item.parentId ?? null) === (page.parentId ?? null),
  );
  const index = siblings.findIndex((item) => item.id === page.id);
  async function submit(action: () => Promise<unknown>) {
    setError(false);
    try {
      await action();
      onClose();
    } catch {
      setError(true);
    }
  }
  function move(by: number) {
    const ordered = [...pages];
    const from = ordered.indexOf(siblings[index]),
      to = ordered.indexOf(siblings[index + by]);
    [ordered[from], ordered[to]] = [ordered[to], ordered[from]];
    if (!online) {
      if (!actorId) throw new Error("An account is required");
      return reorderOfflineNotebookPages({
        notebookId: page.notebookId,
        pages: ordered,
        actorId,
      });
    }
    return reorder.mutateAsync({
      notebookId: page.notebookId,
      data: {
        operationId: crypto.randomUUID(),
        pages: ordered.map((item, i) => ({
          id: item.id,
          position: i + 1,
          expectedRevision: item.revision,
        })),
      },
    });
  }
  const mutation = () => ({
    expectedRevision: page.revision,
    operationId: crypto.randomUUID(),
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{t("notebook.page.settings")}</DialogTitle>
        {onWidthChange && (
          <div className="flex items-center gap-1">
            <span className="mr-auto text-sm">
              {t("notebook.editor.textWidth")}
            </span>
            {[false, true].map((value) => (
              <Button
                key={String(value)}
                size="sm"
                variant={!!wide === value ? "secondary" : "ghost"}
                aria-pressed={!!wide === value}
                onClick={() => onWidthChange(value)}
              >
                {t(value ? "notebook.editor.wide" : "notebook.editor.narrow")}
              </Button>
            ))}
          </div>
        )}
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(() =>
              online
                ? rename.mutateAsync({
                    pageId: page.id,
                    data: { ...titleData, ...moveData, ...mutation() },
                  })
                : actorId
                  ? renameOfflineNotebookPage({
                      page,
                      ...titleData,
                      actorId,
                      ...moveData,
                    })
                  : Promise.reject(new Error("An account is required")),
            );
          }}
        >
          <Label htmlFor="page-title">{t("notebook.editor.pageTitle")}</Label>
          <Input
            id="page-title"
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Label htmlFor="page-parent">{t("notebook.editor.parent")}</Label>
          <Select
            value={
              parentId && pages.some((item) => item.id === parentId)
                ? parentId
                : "root"
            }
            onValueChange={(value) =>
              setParentId(value === "root" ? null : value)
            }
          >
            <SelectTrigger id="page-parent" className="w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="root">{t("notebook.editor.root")}</SelectItem>
              {pageTree(pages, page.id).map(({ page: item, depth }) => (
                <SelectItem key={item.id} value={item.id}>
                  <span style={{ paddingInlineStart: Math.min(depth, 8) * 12 }}>
                    {item.title || t("notebook.page.untitled")}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button disabled={busy}>{t("notebook.editor.apply")}</Button>
        </form>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={busy || index < 1}
            aria-label={t("notebook.page.moveUp")}
            onClick={() => void submit(() => move(-1))}
          >
            <ArrowUp />
          </Button>
          <Button
            variant="outline"
            disabled={busy || index >= siblings.length - 1}
            aria-label={t("notebook.page.moveDown")}
            onClick={() => void submit(() => move(1))}
          >
            <ArrowDown />
          </Button>
          <Button
            variant="destructive"
            disabled={busy || !online}
            onClick={() =>
              confirmDelete
                ? void submit(() =>
                    remove.mutateAsync({ pageId: page.id, data: mutation() }),
                  )
                : setConfirmDelete(true)
            }
          >
            <Trash2 />
            {t(
              confirmDelete
                ? "notebook.page.confirmDelete"
                : "notebook.page.delete",
            )}
          </Button>
        </div>
        {!online && <p role="status">{t("offlinePageDelete")}</p>}
        {error && <p role="alert">{t("errors.unknown_error")}</p>}
      </DialogContent>
    </Dialog>
  );
}
