import { ListTree, Pin, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { ScrollArea } from "@/shared/ui/scroll-area";

export interface PageHeading {
  position: number;
  title: string;
}

export interface MobileOutlineRequest {
  trigger: HTMLButtonElement;
  close: () => void;
}

export function PageOutline({
  headings,
  mobileOutline,
  onSelect,
}: {
  headings: PageHeading[];
  mobileOutline?: MobileOutlineRequest;
  onSelect(position: number): void;
}) {
  const t = useTranslations("notebook.editor");
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [compact, setCompact] = useState(true);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  if (compact)
    return (
      <MobilePageOutline
        headings={headings}
        request={mobileOutline}
        onSelect={onSelect}
      />
    );
  const open = hovered || pinned;
  return (
    <nav
      aria-label={t("outline")}
      className={cn(
        "absolute top-5 left-4 z-10 rounded-lg border bg-popover p-1 shadow-xs",
        open && "w-56 shadow-lg",
      )}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="flex items-center gap-1">
        <Button
          aria-label={t("outline")}
          aria-expanded={open}
          variant="ghost"
          size={open ? "sm" : "icon-sm"}
          className={open ? "min-w-0 flex-1 justify-start" : undefined}
          onClick={() => setHovered(!hovered)}
        >
          <ListTree />
          {open && <span className="truncate">{t("outline")}</span>}
        </Button>
        {open && (
          <Button
            aria-label={t("pin")}
            aria-pressed={pinned}
            size="icon-sm"
            variant="ghost"
            onClick={() => setPinned(!pinned)}
          >
            <Pin />
          </Button>
        )}
      </div>
      {open && (
        <div className="mt-1 flex max-h-72 flex-col overflow-auto border-t pt-1">
          {headings.map((h) => (
            <Button
              className="justify-start truncate"
              variant="ghost"
              size="sm"
              key={h.position}
              onClick={() => onSelect(h.position)}
            >
              {h.title}
            </Button>
          ))}
        </div>
      )}
    </nav>
  );
}

function MobilePageOutline({
  headings,
  request,
  onSelect,
}: {
  headings: PageHeading[];
  request?: MobileOutlineRequest;
  onSelect: (position: number) => void;
}) {
  const t = useTranslations("notebook.editor");
  const returnFocusTo = useRef<HTMLButtonElement | null>(null);
  const selectedPosition = useRef<number | null>(null);

  return (
    <Dialog
      open={Boolean(request)}
      onOpenChange={(open) => {
        if (!open) request?.close();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="inset-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-none"
        onOpenAutoFocus={() => {
          returnFocusTo.current = request?.trigger ?? null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusTo.current?.focus({ preventScroll: true });
          const position = selectedPosition.current;
          selectedPosition.current = null;
          if (position !== null) onSelect(position);
        }}
      >
        <DialogHeader className="min-h-[60px] flex-row items-center justify-between border-b py-2 pr-3 pl-4">
          <DialogTitle>{t("outline")}</DialogTitle>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("closeOutline")}
            >
              <X aria-hidden="true" />
            </Button>
          </DialogClose>
        </DialogHeader>
        <ScrollArea className="min-h-0 flex-1">
          {headings.length ? (
            <ul className="px-3 py-2">
              {headings.map(({ position, title }) => (
                <li key={position}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto min-h-11 w-full justify-start py-2.5 text-left font-normal whitespace-normal"
                    onClick={() => {
                      selectedPosition.current = position;
                      request?.close();
                    }}
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {title}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-sm text-muted-foreground">
              {t("outlineEmpty")}
            </p>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
