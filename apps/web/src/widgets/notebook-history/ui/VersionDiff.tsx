import { NOTEBOOK_CHANGED_BLOCK_PREFIX } from "@power-paint/contracts";
import { useTranslations } from "next-intl";

import type { VersionDiffLine } from "../model/diffText";

export function VersionDiff({ lines }: { lines: VersionDiffLine[] }) {
  const t = useTranslations();
  return (
    <div className="rounded-md border p-3 text-sm">
      {lines.map((line, index) => {
        const complex = line.text.startsWith(NOTEBOOK_CHANGED_BLOCK_PREFIX);
        if (complex && line.type === "unchanged") return null;
        return (
          <p
            key={`${index}-${line.text}`}
            className={
              line.type === "added"
                ? "bg-primary/10"
                : line.type === "removed"
                  ? "bg-destructive/10 text-muted-foreground line-through"
                  : undefined
            }
          >
            {complex ? t("historyBlockChanged") : line.text}
          </p>
        );
      })}
    </div>
  );
}
