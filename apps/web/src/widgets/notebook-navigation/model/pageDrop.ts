import type { NotebookPage } from "@power-paint/contracts";

export type PageDropPlacement = "before" | "inside" | "after";

export interface PageDropTarget {
  targetId: string;
  placement: PageDropPlacement;
}

export interface PageDropPlan {
  parentId: string | null;
  parentChanged: boolean;
  orderChanged: boolean;
  ordered: NotebookPage[];
}

export function dropPlacement(
  offsetY: number,
  height: number,
): PageDropPlacement {
  if (height <= 0 || !Number.isFinite(offsetY) || !Number.isFinite(height))
    return "inside";
  const ratio = offsetY / height;
  if (ratio < 0.3) return "before";
  if (ratio > 0.7) return "after";
  return "inside";
}

export function planPageDrop(
  pages: NotebookPage[],
  draggedId: string,
  target: PageDropTarget,
): PageDropPlan | null {
  const dragged = pages.find((page) => page.id === draggedId);
  const targetPage = pages.find((page) => page.id === target.targetId);
  if (!dragged || !targetPage || dragged.id === targetPage.id) return null;

  const newParentId =
    target.placement === "inside"
      ? targetPage.id
      : (targetPage.parentId ?? null);
  const byId = new Map(pages.map((page) => [page.id, page]));

  if (newParentId !== null) {
    if (!byId.has(newParentId)) return null;
    const seen = new Set<string>([dragged.id]);
    let cursor: string | null = newParentId;
    while (cursor !== null) {
      if (seen.has(cursor)) return null;
      seen.add(cursor);
      cursor = byId.get(cursor)?.parentId ?? null;
    }
  }

  const parentChanged = newParentId !== (dragged.parentId ?? null);
  const group = pages.filter(
    (page) => (page.parentId ?? null) === newParentId && page.id !== dragged.id,
  );
  const targetIndex = group.findIndex((page) => page.id === targetPage.id);
  let insertInGroup: number;
  if (target.placement === "inside") insertInGroup = group.length;
  else {
    if (targetIndex < 0) return null;
    insertInGroup =
      target.placement === "before" ? targetIndex : targetIndex + 1;
  }
  const nextGroupIds = [
    ...group.slice(0, insertInGroup).map((page) => page.id),
    dragged.id,
    ...group.slice(insertInGroup).map((page) => page.id),
  ];
  const groupIdsAfterParentChange = pages
    .map((page) =>
      page.id === dragged.id ? { ...page, parentId: newParentId } : page,
    )
    .filter((page) => (page.parentId ?? null) === newParentId)
    .map((page) => page.id);
  const orderChanged =
    groupIdsAfterParentChange.join("\u0000") !== nextGroupIds.join("\u0000");
  if (!parentChanged && !orderChanged) return null;

  const rest = pages.filter((page) => page.id !== dragged.id);
  let insertInRest: number;
  if (target.placement === "inside") {
    const lastSibling = group[group.length - 1] ?? targetPage;
    insertInRest = rest.findIndex((page) => page.id === lastSibling.id) + 1;
  } else {
    const targetRestIndex = rest.findIndex((page) => page.id === targetPage.id);
    insertInRest =
      target.placement === "before" ? targetRestIndex : targetRestIndex + 1;
  }
  if (insertInRest < 0) return null;
  const movedPage: NotebookPage = { ...dragged, parentId: newParentId };
  const ordered = [
    ...rest.slice(0, insertInRest),
    movedPage,
    ...rest.slice(insertInRest),
  ];

  return { parentId: newParentId, parentChanged, orderChanged, ordered };
}
