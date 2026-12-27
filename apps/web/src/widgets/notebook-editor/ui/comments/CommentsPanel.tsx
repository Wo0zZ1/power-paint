"use client";

import type { Editor } from "@tiptap/core";
import { X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { ROUTES } from "@/shared/config";
import { useWindowSize } from "@/shared/lib/hooks";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  ScrollArea,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/shared/ui";

import type { RelativeAnchor } from "../../model/comments/commentAnchors";
import type { useComments } from "../../model/comments/useComments";

import { CommentComposer } from "./CommentComposer";
import { CommentThread } from "./CommentThread";

interface CommentsPanelProps {
  targetThread?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  comments: ReturnType<typeof useComments>;
  editor: Editor;
  draftAnchor: RelativeAnchor | null;
  clearDraftAnchor: () => void;
}

export function CommentsPanel({
  open,
  onOpenChange,
  targetThread,
  comments,
  editor,
  draftAnchor,
  clearDraftAnchor,
}: CommentsPanelProps) {
  const t = useTranslations();
  const { width } = useWindowSize();
  const [manualTab, setTab] = useState<"fragment" | "page">();
  const target = comments.threads.find((item) => item.id === targetThread);
  const tab =
    manualTab ?? (target?.anchor || draftAnchor ? "fragment" : "page");
  const ready = !!target;
  useEffect(() => {
    if (!open || !targetThread || !ready) return;
    const frame = requestAnimationFrame(() => {
      const node = document.getElementById("comment-" + targetThread);
      const details = node?.closest("details");
      if (details) details.open = true;
      node?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, targetThread, ready]);
  const fragmentCount = comments.threads.filter(
    (thread) => thread.anchor,
  ).length;
  const pageCount = comments.threads.length - fragmentCount;
  const visible = comments.threads.filter(
    (thread) => !thread.resolvedAt && (tab === "fragment") === !!thread.anchor,
  );
  const resolved = comments.threads.filter((thread) => thread.resolvedAt);

  const content = (
    <>
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as typeof tab)}
        className="px-4"
      >
        <TabsList className="w-full">
          <TabsTrigger value="fragment">
            {t("fragmentComments", { count: fragmentCount })}
          </TabsTrigger>
          <TabsTrigger value="page">
            {t("pageComments", { count: pageCount })}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-3 p-4">
          {visible.map((thread) => (
            <CommentThread
              key={thread.id}
              thread={thread}
              comments={comments}
              editor={editor}
            />
          ))}
          {visible.length === 0 && (
            <p className="text-sm text-muted-foreground">{t("noComments")}</p>
          )}
          {resolved.length > 0 && (
            <details>
              <summary>
                {t("resolvedComments", { count: resolved.length })}
              </summary>
              <div className="mt-2 flex flex-col gap-2">
                {resolved.map((thread) => (
                  <CommentThread
                    key={thread.id}
                    thread={thread}
                    comments={comments}
                    editor={editor}
                  />
                ))}
              </div>
            </details>
          )}
        </div>
      </ScrollArea>
      <div className="border-t p-4">
        {comments.signInRequired && (
          <Link href={ROUTES.SIGNIN} className="text-sm text-primary underline">
            {t("signInToComment")}
          </Link>
        )}
        {!comments.signInRequired && comments.canComment && tab === "page" && (
          <CommentComposer
            pageId={comments.pageId}
            onSubmit={(text) => {
              comments.createThread({ text, anchor: null });
              clearDraftAnchor();
            }}
          />
        )}
        {!comments.signInRequired &&
          comments.canComment &&
          tab === "fragment" &&
          draftAnchor && (
            <CommentComposer
              pageId={comments.pageId}
              onSubmit={(text) => {
                comments.createThread({ text, anchor: draftAnchor });
                clearDraftAnchor();
                setTab("fragment");
              }}
            />
          )}
        {!comments.signInRequired &&
          comments.canComment &&
          tab === "fragment" &&
          !draftAnchor && (
            <p className="text-sm text-muted-foreground">
              {t("selectTextToComment")}
            </p>
          )}
      </div>
    </>
  );

  if (width < 1024)
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          SRCloseText={t("closeComments")}
          className="inset-0 top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-none"
        >
          <DialogHeader className="border-b p-4">
            <DialogTitle>{t("comments")}</DialogTitle>
          </DialogHeader>
          {content}
        </DialogContent>
      </Dialog>
    );

  if (!open) return null;
  return (
    <aside
      role="region"
      aria-label={t("comments")}
      className="absolute top-3 right-4 bottom-4 z-40 flex max-h-[calc(100svh-10rem)] w-88 flex-col rounded-xl border bg-popover shadow-lg"
    >
      <div className="flex items-center justify-between px-4 py-3">
        <strong>{t("comments")}</strong>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("closeComments")}
          onClick={() => onOpenChange(false)}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      {content}
    </aside>
  );
}
