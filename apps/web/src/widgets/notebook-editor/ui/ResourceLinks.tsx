import { parseResourceLink } from "@power-paint/contracts";
import { ChevronDown, LayoutDashboard, Notebook, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { ROUTES } from "@/shared/config/routes";
import { useDebounce } from "@/shared/lib/hooks/useDebounce";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";

import {
  resourceData,
  type ResourcePage,
} from "@/entities/resource/model/types";
import { usePrivateResult } from "@/entities/resource/model/usePrivateResult";
import { SourceList } from "@/entities/resource/ui/SourceList";
function address(input: string) {
  if (!input) return "";
  if (parseResourceLink(input)) return input;
  try {
    const url = new URL(input);
    if (!["https:", "http:", "mailto:", "tel:"].includes(url.protocol))
      return null;
    const path = url.pathname + url.search;
    return url.origin === window.location.origin &&
      !url.hash &&
      parseResourceLink(path)
      ? path
      : input;
  } catch {
    return null;
  }
}

export function ResourceLinkForm({
  initial,
  save,
}: {
  initial: string;
  save: (href: string) => void;
}) {
  const t = useTranslations();
  const [input, setInput] = useState(initial);
  const href = address(input.trim());
  const q = useDebounce(input.trim(), 500);
  const url =
    address(q) === null
      ? "/api/dashboard/resources?" + new URLSearchParams({ q, limit: "12" })
      : "";
  const result = usePrivateResult<ResourcePage>(url);
  return (
    <form
      className="w-full space-y-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (href !== null) save(href);
      }}
    >
      <div className="flex items-center gap-1">
        <Input
          autoFocus
          aria-label={t("notebook.editor.link")}
          placeholder={t("notebook.editor.linkSearch")}
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <Button size="sm" disabled={href === null}>
          {t("notebook.editor.apply")}
        </Button>
      </div>
      {url && (
        <div className="max-h-[min(35dvh,16rem)] overflow-y-auto text-sm">
          {!result
            ? t("loading")
            : !result.data
              ? t("error")
              : !result.data.items.length
                ? t("resources.noResults")
                : result.data.items.map((item) => {
                    const { id, name } = resourceData(item);
                    const board = item.kind === "board";
                    const path = board ? ROUTES.BOARD(id) : ROUTES.NOTEBOOK(id);
                    return (
                      <Button
                        key={path}
                        type="button"
                        className="w-full justify-start font-normal"
                        variant="ghost"
                        onClick={() => save(path)}
                      >
                        {board ? <LayoutDashboard /> : <Notebook />}
                        <span className="sr-only">
                          {t(board ? "resources.board" : "resources.notebook")}
                        </span>
                        <span className="truncate">{name}</span>
                      </Button>
                    );
                  })}
        </div>
      )}
    </form>
  );
}

export function Backlinks({ pageId }: { pageId: string }) {
  const t = useTranslations("notebook.editor");
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return (
    <section className="mt-10 border-t pt-3 text-sm">
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Link2 />
        {t("backlinks")}
        <ChevronDown className={open ? "rotate-180" : ""} />
      </Button>
      {mobile ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent
            aria-describedby={undefined}
            SRCloseText={t("closeBacklinks")}
            className="inset-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col rounded-none p-4 sm:max-w-none"
          >
            <DialogHeader>
              <DialogTitle>{t("backlinks")}</DialogTitle>
            </DialogHeader>
            <div className="min-h-0 overflow-auto text-sm">
              <SourceList target="page" id={pageId} />
            </div>
          </DialogContent>
        </Dialog>
      ) : (
        open && <SourceList target="page" id={pageId} />
      )}
    </section>
  );
}
