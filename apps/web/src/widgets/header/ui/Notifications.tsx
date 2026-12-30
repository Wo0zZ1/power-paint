"use client";
import { Bell, CircleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useEffect, useCallback } from "react";

import {
  ContentState,
  LoadingState,
  Button,
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/shared/ui";

import { loadInbox, noticeHref, type Notice } from "../model/inbox";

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
        const data = await loadInbox(controller.signal);
        if (!controller.signal.aborted) {
          setItems(data.items);
          setFailed(data.failed);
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
  const read = useCallback(async (readUrl: string) => {
    try {
      const response = await fetch(readUrl, {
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
        if (!open) return;
        // Пока меню было закрыто, доступ к материалу могли отозвать.
        setItems(undefined);
        setFailed(false);
        refresh((n) => n + 1);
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
        {failed ? (
          <ContentState
            layout="panel"
            error
            icon={<CircleAlert />}
            title={t("errors.unknown_error")}
          />
        ) : !items ? (
          <LoadingState label={t("loading")} />
        ) : (
          !items.length && (
            <ContentState
              layout="panel"
              icon={<Bell />}
              title={t("inbox.empty")}
            />
          )
        )}
        {items?.map((item) => (
          <NoticeRow key={item.readUrl} item={item} read={read} />
        ))}
      </PopoverContent>
    </Popover>
  );
}

function NoticeRow({
  item,
  read,
}: {
  item: Notice;
  read: (url: string) => Promise<void>;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const href = noticeHref(item);
  const detail =
    "page" in item
      ? item.page.title || t("notebook.page.untitled")
      : (item.target?.name ?? item.trashName);
  const content = (
    <>
      <span className="flex items-center gap-2">
        {!item.readAt && (
          <span
            aria-label={t("inbox.unread")}
            role="img"
            className="size-2 shrink-0 rounded-full bg-primary"
          />
        )}
        {t("inbox." + item.kind)}
      </span>
      {detail && (
        <span className="block truncate text-muted-foreground">{detail}</span>
      )}
      {"expiresAt" in item && item.expiresAt && (
        <time
          className="block text-xs text-muted-foreground"
          dateTime={item.expiresAt}
        >
          {t("materials.expires", {
            date: format.dateTime(new Date(item.expiresAt), {
              dateStyle: "medium",
              timeStyle: "short",
            }),
          })}
        </time>
      )}
    </>
  );
  const onClick = () => {
    if (!item.readAt) void read(item.readUrl);
  };
  const className =
    "block w-full rounded-md p-2 text-left text-sm hover:bg-accent";
  if (href)
    return (
      <a className={className} href={href} onClick={onClick}>
        {content}
      </a>
    );
  if (item.readAt) return <div className="p-2 text-sm">{content}</div>;
  return (
    <button type="button" className={className} onClick={onClick}>
      {content}
    </button>
  );
}
