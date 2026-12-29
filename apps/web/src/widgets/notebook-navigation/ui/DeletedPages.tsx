import { useQuery } from "@tanstack/react-query";
import { CircleAlert, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ContentState,
  LoadingState,
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/shared/ui";

import {
  NotebookPagesApi,
  useRestoreNotebookPageMutation,
} from "@/entities/notebook-page";

export function DeletedPages({
  notebookId,
  actorId,
}: {
  notebookId: string;
  actorId: string;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const restore = useRestoreNotebookPageMutation();
  const list = useQuery({
    queryKey: ["deleted-pages", notebookId, actorId],
    queryFn: () => NotebookPagesApi.deleted(notebookId),
    enabled: open,
    gcTime: 0,
    retry: false,
  });
  return (
    <>
      <Button
        className="justify-start"
        size="sm"
        variant="ghost"
        onClick={() => {
          restore.reset();
          setOpen(true);
        }}
      >
        {t("notebook.editor.trashPages")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          aria-describedby={undefined}
          SRCloseText={t("library.close")}
        >
          <DialogTitle>{t("notebook.editor.trashPages")}</DialogTitle>
          {(list.isError || restore.isError) && (
            <ContentState
              layout="row"
              error
              icon={<CircleAlert />}
              title={t("errors.unknown_error")}
            />
          )}
          {list.isFetching ? (
            <LoadingState label={t("loading")} />
          ) : (
            !list.isError && (
              <div className="max-h-[60svh] overflow-y-auto">
                {!list.data?.length && (
                  <ContentState
                    layout="panel"
                    icon={<Trash2 />}
                    title={t("notebook.editor.noDeleted")}
                  />
                )}
                {list.data?.map((page) => (
                  <div
                    key={page.id}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm">
                        {page.title || t("notebook.page.untitled")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {page.deletedAt &&
                          new Date(page.deletedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={restore.isPending}
                      onClick={() =>
                        restore.mutate(
                          {
                            pageId: page.id,
                            data: {
                              expectedRevision: page.revision,
                              operationId: crypto.randomUUID(),
                            },
                          },
                          { onSettled: () => void list.refetch() },
                        )
                      }
                    >
                      {t("notebook.editor.restorePage")}
                    </Button>
                  </div>
                ))}
              </div>
            )
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
