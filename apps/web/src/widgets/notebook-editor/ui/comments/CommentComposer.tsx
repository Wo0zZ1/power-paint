"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Button, Textarea } from "@/shared/ui";

import { insertMention, mentionAt } from "../../model/comments/mention";

type Participant = { id: string; name: string };

export function CommentComposer({
  pageId,
  onSubmit,
  label,
}: {
  pageId: string;
  onSubmit: (text: string) => void;
  label?: string;
}) {
  const t = useTranslations();
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState<number | null>(null);
  const [people, setPeople] = useState<Participant[]>([]);
  const mention = caret === null ? null : mentionAt(text, caret);
  const active = Boolean(mention);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const response = await fetch(`/api/notebook-pages/${pageId}/mentions`, {
          signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Cannot load mention suggestions");
        const rows: Participant[] = await response.json();
        if (!signal.aborted) setPeople(rows);
      } catch (error) {
        if (!signal.aborted)
          console.warn("Mention suggestions unavailable", error);
      }
    }
    void load();
    return () => {
      controller.abort();
      setPeople([]);
    };
  }, [active, pageId]);

  const matches = mention
    ? people
        .filter(({ name }) =>
          name
            .normalize()
            .toLowerCase()
            .startsWith(mention.query.normalize().toLowerCase()),
        )
        .slice(0, 5)
    : [];

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        onSubmit(text);
        setText("");
      }}
    >
      <Textarea
        ref={field}
        placeholder={t("inbox.hint")}
        aria-label={label ?? t("commentInput")}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setCaret(event.target.selectionStart);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onKeyDown={(event) => {
          if (active && event.key === "Escape") {
            event.stopPropagation();
            setCaret(null);
          }
        }}
      />
      {mention && matches.length > 0 && (
        <div className="flex max-h-36 flex-col overflow-y-auto rounded-md border bg-popover p-1">
          {matches.map(({ id, name }) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant="ghost"
              className="shrink-0 justify-start"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (caret === null) return;
                const next = insertMention(text, mention.start, caret, name);
                setText(next.text);
                setCaret(null);
                requestAnimationFrame(() => {
                  field.current?.focus();
                  field.current?.setSelectionRange(next.caret, next.caret);
                });
              }}
            >
              <span className="truncate">@{name}</span>
            </Button>
          ))}
        </div>
      )}
      <Button type="submit" size="sm" disabled={!text.trim()}>
        {t("sendComment")}
      </Button>
    </form>
  );
}
