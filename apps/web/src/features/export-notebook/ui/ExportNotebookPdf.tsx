"use client";

import { Download, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { GET_BASE_API_URL, fetchInitWithCookies } from "@/shared/api";
import { Button } from "@/shared/ui";
import { Checkbox } from "@/shared/ui/checkbox";
type Scope = "page" | "notebook" | "selection";

export function ExportNotebookPdf({
  notebookId,
  pageId,
  online,
  pages = [],
}: {
  notebookId: string;
  pageId: string;
  online: boolean;
  pages?: { id: string; title: string }[];
}) {
  const labels = useTranslations();
  const [selected, setSelected] = useState<string[] | null>(null);
  const ids = pages
    .filter((page) => selected?.includes(page.id))
    .map((page) => page.id);
  const t = useTranslations("notebookPdf");
  const [pending, setPending] = useState<Scope | null>(null);
  const [error, setError] = useState<"failed" | "limit" | null>(null);

  async function download(scope: Scope) {
    if (pending || !online) return;
    setPending(scope);
    setError(null);
    try {
      const path =
        scope === "page"
          ? "/notebook-pages/" + pageId
          : "/notebooks/" + notebookId;
      const response = await fetch(
        GET_BASE_API_URL() + path + "/export",
        scope === "selection"
          ? {
              ...fetchInitWithCookies(),
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ pageIds: ids }),
            }
          : fetchInitWithCookies(),
      );
      if (!response.ok) {
        setError(response.status === 413 ? "limit" : "failed");
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement("a");
        const name = /filename\*=UTF-8''([^;]+)/i.exec(
          response.headers.get("content-disposition") ?? "",
        )?.[1];
        link.download = name ? decodeURIComponent(name) : "notebook.pdf";
        link.href = url;
        link.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setError("failed");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {(["page", "notebook"] as const).map((scope) => (
        <Button
          key={scope}
          type="button"
          variant="outline"
          size="sm"
          disabled={!online || !!pending}
          aria-busy={pending === scope}
          onClick={() => void download(scope)}
        >
          {pending === scope ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Download aria-hidden />
          )}
          {t(scope)}
        </Button>
      ))}
      {!!pages.length && (
        <Button
          size="sm"
          variant="outline"
          aria-expanded={!!selected}
          disabled={!online || !!pending}
          onClick={() => setSelected(selected ? null : [pageId])}
        >
          {labels("notebook.editor.selectedPages")}
        </Button>
      )}
      {selected && (
        <div className="grid w-full min-w-0 gap-2">
          <div className="max-h-[30svh] overflow-y-auto">
            {pages.map((page) => (
              <label
                key={page.id}
                className="flex items-center gap-2 py-1 text-sm"
              >
                <Checkbox
                  checked={ids.includes(page.id)}
                  disabled={
                    !!pending || (!ids.includes(page.id) && ids.length >= 100)
                  }
                  onCheckedChange={(v) =>
                    setSelected(
                      v
                        ? [...ids, page.id]
                        : ids.filter((id) => id !== page.id),
                    )
                  }
                />
                <span className="truncate">
                  {page.title || labels("notebook.page.untitled")}
                </span>
              </label>
            ))}
          </div>
          <Button
            size="sm"
            disabled={!ids.length || !!pending || !online}
            onClick={() => void download("selection")}
          >
            {labels("notebook.editor.downloadPages", { count: ids.length })}
          </Button>
        </div>
      )}
      {!online && (
        <p className="w-full text-sm text-muted-foreground">{t("offline")}</p>
      )}
      {error && (
        <p role="alert" className="w-full text-sm text-destructive">
          {t(error)}
        </p>
      )}
    </div>
  );
}
