"use client";

import { Bell, CheckCheck, CircleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  ContentState,
  LoadingState,
  Button,
  Popover,
  PopoverTrigger,
  PopoverContent,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  Switch,
  Label,
} from "@/shared/ui";

import { noticeHref, type Notice } from "../model/inbox";
import { useInbox } from "../model/notificationQueries";

export function Notifications({ actor }: { actor: string }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [center, setCenter] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const { query, change } = useInbox(actor, onlyUnread);
  const pages = query.isError ? [] : (query.data?.pages ?? []);
  const unread = pages[0]?.unread ?? 0;
  const items = pages.flatMap((page) => page.items);
  const failed = query.isError || pages.some((page) => page.failed);
  const showLoading =
    query.isPending ||
    (query.isFetching && !query.isFetchingNextPage && !change.isPending);
  const read = (url: string) => change.mutate(url);
  const content = (
    <>
      {showLoading ? (
        <LoadingState label={t("loading")} />
      ) : (
        <>
          {(failed || change.isError) && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-md bg-muted p-3 text-sm"
            >
              <CircleAlert className="size-4 shrink-0" />
              <span className="grow">{t("errors.unknown_error")}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (change.isError && change.variables)
                    read(change.variables);
                  else void query.refetch();
                }}
              >
                {t("library.retry")}
              </Button>
            </div>
          )}
          {!failed && !items.length && !query.hasNextPage && (
            <ContentState
              layout="panel"
              icon={<Bell />}
              title={t(onlyUnread ? "inbox.caughtUp" : "inbox.empty")}
            />
          )}
          {center ? (
            <History items={items} read={read} />
          ) : (
            items
              .slice(0, 6)
              .map((item) => (
                <NoticeRow key={item.id} item={item} read={read} />
              ))
          )}
          {center && query.hasNextPage && (
            <Button
              variant="ghost"
              className="w-full"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {t(query.isFetchingNextPage ? "loading" : "library.more")}
            </Button>
          )}
        </>
      )}
    </>
  );
  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) void query.refetch();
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
          className="flex max-h-[70dvh] w-80 max-w-[calc(100vw-2rem)] flex-col gap-1 p-2"
        >
          <h2 className="px-2 py-1.5 text-sm font-semibold">
            {t("inbox.title")}
          </h2>
          <div className="min-h-0 overflow-y-auto">{content}</div>
          <div className="border-t pt-1">
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                setOpen(false);
                setCenter(true);
                void query.refetch();
              }}
            >
              {t("inbox.all")}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <Dialog
        open={center}
        onOpenChange={(next) => {
          setCenter(next);
          if (!next) setOnlyUnread(false);
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          SRCloseText={t("library.close")}
          className="grid-rows-[auto_auto_minmax(0,1fr)] gap-3 max-sm:h-dvh max-sm:w-screen max-sm:max-w-none max-sm:rounded-none sm:h-[min(42rem,85dvh)] sm:max-w-lg"
        >
          <DialogHeader className="pr-8">
            <DialogTitle>{t("inbox.all")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <Label className="flex items-center gap-2">
              <Switch
                checked={onlyUnread}
                onCheckedChange={setOnlyUnread}
                aria-label={t("inbox.filter")}
              />
              {t("inbox.filter")}
            </Label>
            <Button
              size="sm"
              variant="ghost"
              disabled={!unread || change.isPending}
              onClick={() => read("/api/notifications/read-all")}
            >
              <CheckCheck />
              {t("inbox.markAll")}
            </Button>
          </div>
          <div
            key={String(onlyUnread)}
            className="min-h-0 overflow-y-auto overscroll-contain"
          >
            {content}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function History({
  items,
  read,
}: {
  items: Notice[];
  read: (url: string) => void;
}) {
  const format = useFormatter();
  const groups = new Map<string, Notice[]>();
  for (const item of items) {
    const day = format.dateTime(new Date(item.createdAt), {
      dateStyle: "long",
    });
    const rows = groups.get(day) ?? [];
    rows.push(item);
    groups.set(day, rows);
  }
  return Array.from(groups, ([date, rows]) => (
    <section key={date} className="mb-4">
      <h3 className="px-2 py-1 text-xs font-medium text-muted-foreground">
        {date}
      </h3>
      {rows.map((item) => (
        <NoticeRow key={item.id} item={item} read={read} time />
      ))}
    </section>
  ));
}

function NoticeRow({
  item,
  read,
  time,
}: {
  item: Notice;
  read: (url: string) => void;
  time?: boolean;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const href = noticeHref(item);
  let detail: string | null | undefined;
  if ("page" in item) detail = item.page.title || t("notebook.page.untitled");
  else if ("board" in item) detail = item.board.name;
  else detail = item.target?.name ?? item.trashName;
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
        <span className="min-w-0 grow">{t("inbox." + item.kind)}</span>
        {time && (
          <time
            className="shrink-0 text-xs tabular-nums text-muted-foreground"
            dateTime={item.createdAt}
          >
            {format.dateTime(new Date(item.createdAt), { timeStyle: "short" })}
          </time>
        )}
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
