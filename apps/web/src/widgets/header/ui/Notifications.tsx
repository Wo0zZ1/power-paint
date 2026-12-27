"use client";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useEffect, useCallback } from "react";

import { ROUTES } from "@/shared/config";
import { Button, Popover, PopoverTrigger, PopoverContent } from "@/shared/ui";

type Notice = {
  id: string;
  kind: "reply" | "mention";
  pageId: string;
  threadId: string;
  readAt: string | null;
  page: { title: string; notebookId: string };
};
const path = "/api/notebook-pages/notifications";

export function Notifications() {
  const t = useTranslations();
  const [items, setItems] = useState<Notice[]>();
  const [failed, setFailed] = useState(false);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const response = await fetch(path, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Cannot load notifications");
        const data: Notice[] = await response.json();
        if (!controller.signal.aborted) {
          setItems(data);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setItems(undefined);
          setFailed(true);
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(load, 60000);
    }
    void load();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [revision]);
  const unread = items?.filter((item) => !item.readAt).length ?? 0;
  const read = useCallback(async (id: string) => {
    try {
      const response = await fetch(path + "/" + id + "/read", {
        method: "POST",
        keepalive: true,
      });
      if (response.ok) refresh((n) => n + 1);
    } catch {
      console.warn("Could not mark notification as read");
    }
  }, []);
  return (
    <Popover
      onOpenChange={(open) => {
        if (open) refresh((n) => n + 1);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={t("inbox.label", { count: unread })}
        >
          <Bell />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 rounded-full bg-primary px-1 text-xs text-primary-foreground">
              {unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[70dvh] w-80 max-w-[calc(100vw-2rem)] overflow-auto p-2"
      >
        <h2 className="p-2 text-sm font-semibold">{t("inbox.title")}</h2>
        {!items?.length && (
          <p className="p-2 text-sm text-muted-foreground">
            {t(
              failed
                ? "errors.unknown_error"
                : items
                  ? "inbox.empty"
                  : "loading",
            )}
          </p>
        )}
        {items?.map((item) => (
          <a
            key={item.id}
            className="block rounded-md p-2 text-sm hover:bg-accent"
            href={
              ROUTES.NOTEBOOK(item.page.notebookId, item.pageId) +
              "#comment-" +
              item.threadId
            }
            onClick={() => {
              if (!item.readAt) void read(item.id);
            }}
          >
            <span className="flex items-center gap-2">
              {!item.readAt && (
                <span
                  aria-label={t("inbox.unread")}
                  role="img"
                  className="size-2 rounded-full bg-primary"
                />
              )}
              {t("inbox." + item.kind)}
            </span>
            <span className="block truncate text-muted-foreground">
              {item.page.title || t("notebook.page.untitled")}
            </span>
          </a>
        ))}
      </PopoverContent>
    </Popover>
  );
}
