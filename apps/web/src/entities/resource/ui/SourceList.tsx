import { useTranslations } from "next-intl";

import { ROUTES } from "@/shared/config/routes";

import { usePrivateResult } from "../model/usePrivateResult";

interface Source {
  id: string;
  notebookId: string;
  title: string;
  notebook: { name: string };
}

export function SourceList({
  target,
  id,
}: {
  target: "page" | "board";
  id: string;
}) {
  const t = useTranslations();
  const result = usePrivateResult<Source[]>(
    "/api/notebooks/backlinks/" + target + "/" + id,
  );
  if (!result) return <p>{t("loading")}</p>;
  if (!result.data) return <p>{t("error")}</p>;
  if (!result.data.length) return <p>{t("notebook.editor.noBacklinks")}</p>;
  return (
    <ul>
      {result.data.map((source) => (
        <li key={source.id}>
          <a
            className="block rounded-md px-2 py-2 break-words hover:bg-accent"
            href={ROUTES.NOTEBOOK(source.notebookId, source.id)}
          >
            <span className="text-muted-foreground">
              {source.notebook.name} /{" "}
            </span>
            {source.title || t("notebook.page.untitled")}
          </a>
        </li>
      ))}
    </ul>
  );
}
