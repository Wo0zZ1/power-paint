import { BookOpen, FileText } from "lucide-react";
import { useTranslations } from "next-intl";

export function NotebookPreview({ titles = [] }: { titles?: string[] }) {
  const t = useTranslations("notebook.page");
  return (
    <div className="flex aspect-video items-center justify-center overflow-hidden bg-muted px-5 pt-9 pb-3">
      {titles.length ? (
        <ol className="flex h-full w-full flex-col justify-center gap-2 overflow-hidden rounded-md border bg-background px-4 text-sm">
          {titles.map((title, index) => (
            <li className="flex items-center gap-2" key={index}>
              <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{title.trim() || t("untitled")}</span>
            </li>
          ))}
        </ol>
      ) : (
        <BookOpen aria-hidden className="size-9 text-muted-foreground" />
      )}
    </div>
  );
}
