import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { useDebounce } from "@/shared/lib/hooks/useDebounce";
import { Button } from "@/shared/ui/button";

import type { PageMatch } from "@/entities/notebook-page";

interface Props {
  notebookId: string;
  query: string;
  onSelect: (hit: PageMatch) => void;
  onResults?: (items: PageMatch[]) => void;
  hasTitles: boolean;
}

export function ContentMatches({
  notebookId,
  query,
  onSelect,
  hasTitles,
  onResults,
}: Props) {
  const t = useTranslations();
  const q = useDebounce(query.trim(), 500);
  const [result, setResult] = useState<{
    query: string;
    items: PageMatch[];
    pending: boolean;
    error?: boolean;
  }>();
  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    const items: PageMatch[] = [];
    async function search() {
      try {
        const params = new URLSearchParams({ q });
        const seen = new Set<string>();
        while (!controller.signal.aborted) {
          const response = await fetch(
            `/api/notebooks/${notebookId}/search?${params}`,
            { signal: controller.signal, cache: "no-store" },
          );
          if (!response.ok) throw new Error("Page search failed");
          const batch: { items: PageMatch[]; nextCursor: string | null } =
            await response.json();
          if (controller.signal.aborted) return;
          items.push(...batch.items);
          const cursor = batch.nextCursor;
          setResult({ query: q, items: [...items], pending: Boolean(cursor) });
          if (!cursor) return;
          if (seen.has(cursor)) throw new Error("Repeated page cursor");
          seen.add(cursor);
          params.set("after", cursor);
        }
      } catch {
        if (!controller.signal.aborted)
          setResult({ query: q, items, error: true, pending: false });
      }
    }
    void search();
    return () => controller.abort();
  }, [notebookId, q]);
  if (!q) return null;
  const current = result?.query === q ? result : undefined;
  return (
    <>
      {current?.items.map((hit) => (
        <Button
          type="button"
          className="h-auto flex-col items-start gap-1 px-3 text-left font-normal whitespace-normal"
          variant="ghost"
          key={hit.pageId + ":" + hit.anchor}
          disabled={current.pending}
          onClick={() => {
            onResults?.(current.items);
            onSelect(hit);
          }}
        >
          <span className="max-w-full truncate font-medium">
            {hit.title || t("notebook.page.untitled")}
          </span>
          <span className="text-xs break-all text-muted-foreground">
            {hit.before}
            <mark className="rounded-sm bg-accent font-semibold text-accent-foreground">
              {hit.match}
            </mark>
            {hit.after}
          </span>
        </Button>
      ))}
      {(!current || current.pending) && (
        <p role="status" className="p-3 text-sm text-muted-foreground">
          {t("loading")}
        </p>
      )}
      {current?.error && (
        <p role="alert" className="p-3 text-sm">
          {t("errors.unknown_error")}
        </p>
      )}
      {current &&
        !current.pending &&
        !current.error &&
        !current.items.length &&
        !hasTitles && (
          <p className="p-3 text-sm text-muted-foreground">
            {t("resources.noResults")}
          </p>
        )}
    </>
  );
}
