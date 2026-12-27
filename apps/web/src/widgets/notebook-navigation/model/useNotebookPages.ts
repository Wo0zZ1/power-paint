"use client";

import type { NotebookPage, NotebookWithAccess } from "@power-paint/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ROUTES } from "@/shared/config";
import { useOnlineStatus } from "@/shared/lib/hooks/useOnlineStatus";

import {
  useCreateNotebookPageMutation,
  useNotebookPagesQuery,
} from "@/entities/notebook-page";
import { NotebookPageRequestError } from "@/entities/notebook-page/model/api";
import {
  NOTEBOOK_METADATA_CHANGED,
  pageScopeKey,
  readPageSnapshot,
  recordServerPages,
  updatePageSnapshot,
  type PageSnapshot,
} from "@/entities/notebook-page/model/offline/metadataStore";
import {
  applyPageOperations,
  createOfflineNotebookPage,
  syncNotebookPageOperations,
} from "@/entities/notebook-page/model/offline/offlinePages";
import { getNotebookPagesQueryKey } from "@/entities/notebook-page/model/queries";

export function useNotebookPages(
  notebookId: string,
  actorId: string | null = null,
  freshNotebook?: NotebookWithAccess,
  canSync = false,
) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const online = useOnlineStatus();
  const pagesQuery = useNotebookPagesQuery(notebookId, actorId);
  const { data, refetch, isPending, isError } = pagesQuery;
  const createPageMutation = useCreateNotebookPageMutation();
  const scope = useMemo(() => ({ notebookId, actorId }), [notebookId, actorId]);
  const [local, setLocal] = useState<{ key: string; snapshot: PageSnapshot }>();
  const [syncError, setSyncError] = useState(false);
  const syncingRef = useRef(false);
  const loadMetadataRef = useRef<() => void>(() => {});
  const metadataReadId = useRef(0);
  const requestSync = useRef<() => void>(() => {});
  const scopeKey = pageScopeKey(scope);
  const snapshot = local?.key === scopeKey ? local.snapshot : undefined;
  const queryError = pagesQuery.error;
  const hasCachedPageList =
    snapshot?.pages !== undefined &&
    (!online ||
      ((pagesQuery.isRefetchError || data === undefined) &&
        (queryError instanceof TypeError ||
          (queryError instanceof NotebookPageRequestError &&
            queryError.status >= 500))));
  const pages = applyPageOperations(
    (hasCachedPageList ? snapshot.pages : data) ?? [],
    snapshot?.operations ?? [],
  );
  const requestedPageId = searchParams.get("page");
  const requestedPage = pages.find((page) => page.id === requestedPageId);
  const waitingForLocalPage = Boolean(
    actorId && requestedPageId && !requestedPage && !snapshot,
  );
  const currentPage =
    requestedPage ?? (waitingForLocalPage ? undefined : pages[0]);
  const isCurrentPageAcknowledged = !snapshot?.operations.some(
    (operation) =>
      operation.kind === "create" && operation.pageId === currentPage?.id,
  );

  const navigate = useCallback(
    (page: NotebookPage, replace = false) => {
      const url = ROUTES.NOTEBOOK(notebookId, page.id);
      if (!navigator.onLine) {
        if (replace) window.history.replaceState(null, "", url);
        else window.history.pushState(null, "", url);
      } else if (replace) router.replace(url);
      else router.push(url);
    },
    [notebookId, router],
  );

  useEffect(() => {
    if (currentPage && currentPage.id !== requestedPageId)
      navigate(currentPage, true);
  }, [currentPage, navigate, requestedPageId]);

  useEffect(() => {
    let active = true;
    const load = () => {
      const readId = ++metadataReadId.current;
      void readPageSnapshot(scope)
        .then((snapshot) => {
          if (active && readId === metadataReadId.current)
            setLocal({ key: scopeKey, snapshot });
        })
        .catch(() => {
          if (active && readId === metadataReadId.current)
            setLocal({
              key: scopeKey,
              snapshot: { operations: [], missingPages: [] },
            });
        });
    };
    loadMetadataRef.current = load;
    const handleMetadata = (event: Event) => {
      if (
        (event as CustomEvent<string>).detail === scopeKey &&
        !syncingRef.current
      )
        load();
    };
    window.addEventListener(NOTEBOOK_METADATA_CHANGED, handleMetadata);
    load();
    return () => {
      active = false;
      if (loadMetadataRef.current === load) loadMetadataRef.current = () => {};
      window.removeEventListener(NOTEBOOK_METADATA_CHANGED, handleMetadata);
    };
  }, [scope, scopeKey]);

  useEffect(() => {
    if (data) void recordServerPages(scope, data).catch(() => {});
  }, [scope, data]);

  useEffect(() => {
    if (freshNotebook)
      void updatePageSnapshot(scope, (snapshot) => ({
        ...snapshot,
        notebook: freshNotebook,
      })).catch(() => {});
  }, [scope, freshNotebook]);

  useEffect(() => {
    if (!online || !actorId || !canSync) return;
    let active = true;
    let requested = false;
    const sync = async () => {
      requested = true;
      if (syncingRef.current) return;
      syncingRef.current = true;
      try {
        while (active && requested && navigator.onLine) {
          requested = false;
          const result = await syncNotebookPageOperations(scope);
          if (!active) return;
          setSyncError(result.remaining > 0);
          if (result.synced > 0) {
            await queryClient.cancelQueries({
              queryKey: getNotebookPagesQueryKey(scope),
              exact: true,
            });
            if (!active) return;
            await refetch();
          }
        }
      } catch {
        if (active) setSyncError(true);
      } finally {
        if (active) {
          syncingRef.current = false;
          loadMetadataRef.current();
        }
      }
    };
    requestSync.current = () => void sync();
    void sync();
    return () => {
      active = false;
      requestSync.current = () => {};
      syncingRef.current = false;
    };
  }, [online, actorId, canSync, queryClient, refetch, scope]);

  const createPage = async () => {
    const clientPageId = crypto.randomUUID();
    const operationId = crypto.randomUUID();
    const createOffline = async () => {
      if (!actorId) throw new Error("An account is required");
      const { page, snapshot } = await createOfflineNotebookPage({
        notebookId,
        title: "",
        position: Math.max(0, ...pages.map((page) => page.position ?? 0)) + 1,
        createdBy: actorId,
        pageId: clientPageId,
        operationId,
      });
      metadataReadId.current++;
      setLocal({ key: scopeKey, snapshot });
      return page;
    };
    let page: NotebookPage;
    if (!navigator.onLine) page = await createOffline();
    else {
      try {
        page = await createPageMutation.mutateAsync({
          notebookId,
          data: { title: "", clientPageId, operationId },
        });
      } catch (error) {
        if (!(error instanceof TypeError) && navigator.onLine) throw error;
        page = await createOffline();
        requestSync.current();
      }
    }
    navigate(page);
    return page;
  };

  return {
    pages,
    currentPage,
    isCurrentPageAcknowledged,
    cachedNotebook: snapshot?.notebook,
    missingPages: snapshot?.missingPages ?? [],
    online,
    isPending: waitingForLocalPage || (online ? isPending : !data && !snapshot),
    isError: online
      ? isError && !hasCachedPageList
      : !!snapshot && !snapshot.pages && !data,
    refetch,
    isCreatingPage: createPageMutation.isPending,
    syncError,
    selectPage: navigate,
    createPage,
  };
}
