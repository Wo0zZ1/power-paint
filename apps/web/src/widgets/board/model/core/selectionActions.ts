import type { StoreApi } from "zustand";

import { expandIdsWithGroups } from "../lib/grouping";
import type { ElementType, SelectionType } from "../types";

export interface SelectionActions {
  selectionType: SelectionType;
  setSelectionType: (type: SelectionType) => void;
  selectedIds: Set<string>;
  select: (id: string) => void;
  selectMany: (ids: Set<string>) => void;
  pureSelect: (id: string) => void;
  pureSelectMany: (ids: Set<string>) => void;
  toggleSelect: (id: string) => void;
  toggleSelectMany: (ids: Set<string>) => void;
  deselect: (id: string) => void;
  deselectMany: (ids: Set<string>) => void;
  clearSelection: () => void;
}

export interface SelectionStore extends SelectionActions {
  elements: Map<string, ElementType>;
}

const toggle = (state: SelectionStore, ids: Set<string>) => {
  const selectedIds = new Set(state.selectedIds);
  const expandedIds = expandIdsWithGroups(state.elements, ids);
  const hasAll = Array.from(expandedIds).every((id) => selectedIds.has(id));

  if (hasAll) expandedIds.forEach((id) => selectedIds.delete(id));
  else expandedIds.forEach((id) => selectedIds.add(id));
  return { selectedIds };
};

export const createSelectionActions = (
  set: StoreApi<SelectionStore>["setState"],
): SelectionActions => ({
  selectionType: "none",
  setSelectionType: (type) => set({ selectionType: type }),
  selectedIds: new Set(),

  select: (id) =>
    set((state) => {
      const selectedIds = new Set(state.selectedIds);
      const expandedIds = expandIdsWithGroups(state.elements, new Set([id]));
      expandedIds.forEach((expandedId) => selectedIds.add(expandedId));
      return { selectedIds };
    }),

  selectMany: (ids) =>
    set((state) => {
      const selectedIds = new Set(state.selectedIds);
      const expandedIds = expandIdsWithGroups(state.elements, ids);
      expandedIds.forEach((id) => selectedIds.add(id));
      return { selectedIds };
    }),

  pureSelect: (id) =>
    set((state) => ({
      selectedIds: expandIdsWithGroups(state.elements, new Set([id])),
    })),

  pureSelectMany: (ids) =>
    set((state) => ({ selectedIds: expandIdsWithGroups(state.elements, ids) })),

  toggleSelect: (id) => set((state) => toggle(state, new Set([id]))),

  toggleSelectMany: (ids) =>
    set((state) => {
      let next = state;
      for (const id of ids)
        next = {
          ...next,
          selectedIds: toggle(next, new Set([id])).selectedIds,
        };
      return { selectedIds: next.selectedIds };
    }),

  deselect: (id) =>
    set((state) => {
      const selectedIds = new Set(state.selectedIds);
      const expandedIds = expandIdsWithGroups(state.elements, new Set([id]));
      expandedIds.forEach((expandedId) => selectedIds.delete(expandedId));
      return { selectedIds };
    }),

  deselectMany: (ids) =>
    set((state) => {
      const selectedIds = new Set(state.selectedIds);
      const expandedIds = expandIdsWithGroups(state.elements, ids);
      expandedIds.forEach((id) => selectedIds.delete(id));
      return { selectedIds };
    }),

  clearSelection: () => set({ selectedIds: new Set() }),
});
