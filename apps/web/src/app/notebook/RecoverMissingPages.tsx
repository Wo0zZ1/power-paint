import type { NotebookPage } from "@power-paint/contracts";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/shared/ui";

import { NotebookPagesApi } from "@/entities/notebook-page";

import {
  acknowledgeRecovery,
  hasPendingPageContent,
  readRecoveryContent,
} from "@/widgets/notebook-editor";

interface RecoverMissingPagesProps {
  pages: NotebookPage[];
  actorId: string;
  onRecovered(page: NotebookPage): void | Promise<void>;
}

export function RecoverMissingPages({
  pages,
  actorId,
  onRecovered,
}: RecoverMissingPagesProps) {
  return pages.map((page) => (
    <RecoveryNotice
      key={page.id}
      page={page}
      actorId={actorId}
      onRecovered={onRecovered}
    />
  ));
}

function RecoveryNotice({
  page,
  actorId,
  onRecovered,
}: Omit<RecoverMissingPagesProps, "pages"> & { page: NotebookPage }) {
  const t = useTranslations();
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void hasPendingPageContent(page.id, actorId)
      .then((pending) => {
        if (active) setPending(pending);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [page.id, actorId]);

  async function recover() {
    setBusy(true);
    setError(false);
    try {
      const draft = await readRecoveryContent(page.id, actorId);
      if (!draft) {
        setPending(false);
        return;
      }
      const { clientPageId, operationId, state } = draft;
      const copy = await NotebookPagesApi.recoverCopy({
        pageId: page.id,
        data: { clientPageId, operationId, state, title: page.title },
      });
      await acknowledgeRecovery(page.id, actorId, operationId);
      setPending(false);
      await onRecovered(copy);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (!pending && !error) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
      {pending && (
        <>
          <p>
            {t("recoverPageDescription", {
              title: page.title || t("notebook.page.untitled"),
            })}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void recover()}
          >
            {t("recoverPageCopy")}
          </Button>
        </>
      )}
      {error && <p role="alert">{t("errors.unknown_error")}</p>}
    </div>
  );
}
