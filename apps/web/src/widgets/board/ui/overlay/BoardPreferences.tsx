"use client";

import { Settings, Download, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { cn } from "@/shared/lib/utils";
import { useSession } from "@/shared/session";
import { Label, Popover, PopoverContent, PopoverTrigger } from "@/shared/ui";
import { Switch } from "@/shared/ui";
import { Button } from "@/shared/ui/button";

import { SourceList } from "@/entities/resource/ui/SourceList";

import { useBoardPreferences } from "@/widgets/board/model/core/useBoardPreferences";

import { useBoardStore } from "../../model/core/useBoardStore";
import { exportBoard } from "../../model/lib/boardExport";

export function BoardPreferences({
  className,
  boardId,
  background,
}: {
  className?: string;
  boardId: string;
  background: string;
}) {
  const { user } = useSession();
  const library = useTranslations("library");
  const [sources, showSources] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = useTranslations("notebook.editor");
  const t = useTranslations("board.preferences");

  const {
    showCursors,
    showOffscreenCursors,
    setShowCursors,
    setShowOffscreen,
  } = useBoardPreferences();

  async function download(format: "png" | "svg") {
    setBusy(true);
    setFailed(false);
    try {
      const layer = useBoardStore.getState().contentLayer;
      if (!layer) throw new Error("Missing content layer");
      const file = await exportBoard(layer, background, format);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "board-" + boardId + "." + format;
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      link.click();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) {
          showSources(false);
          setFailed(false);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className={cn(
            "rounded-full bg-background/80 backdrop-blur-sm shadow-sm",
            className,
          )}
          aria-label={t("title")}
          title={t("title")}
        >
          <Settings className="size-5" />
        </Button>
      </PopoverTrigger>

      <PopoverContent side="top" align="end" sideOffset={8}>
        {user && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => window.dispatchEvent(new Event("paint-commands"))}
          >
            {library("commands")}
          </Button>
        )}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="show-cursors" className="text-xs">
              {t("show_cursors")}
            </Label>
            <Switch
              id="show-cursors"
              checked={showCursors}
              onCheckedChange={(v) => setShowCursors(Boolean(v))}
            />
          </div>

          <div className="flex items-center justify-between">
            <Label
              htmlFor="show-offscreen-cursors"
              className={cn("text-xs transition-opacity", {
                "opacity-50": !showCursors,
              })}
            >
              {t("show_offscreen_cursors")}
            </Label>
            <Switch
              id="show-offscreen-cursors"
              disabled={!showCursors}
              checked={showOffscreenCursors}
              onCheckedChange={(v) => setShowOffscreen(Boolean(v))}
            />
          </div>
          <div className="flex gap-2 border-t pt-2">
            {(["png", "svg"] as const).map((format) => (
              <Button
                key={format}
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void download(format)}
              >
                <Download />
                {t("export", { format: format.toUpperCase() })}
              </Button>
            ))}
          </div>
          {failed && (
            <p role="alert" className="text-sm text-destructive">
              {t("export_error")}
            </p>
          )}
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={sources}
            onClick={() => showSources(!sources)}
          >
            <Link2 />
            {label("backlinks")}
          </Button>
          {sources && (
            <div className="max-h-40 overflow-auto text-sm">
              <SourceList target="board" id={boardId} />
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default BoardPreferences;
