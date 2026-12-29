import type * as Y from "yjs";
import type { StoreApi } from "zustand";

import {
  expandIdsWithGroups,
  getGroupingSelectionState,
} from "../lib/grouping";
import { generateId } from "../lib/utils";
import type { ElementType } from "../types";

import {
  getElementOrderUpdates,
  getElementZIndex,
  type ElementOrder,
} from "./elementOrder";
import type { ElementSync } from "./elementSync";
import type { SelectionStore } from "./selectionActions";

export interface ElementActions {
  bringToFront: (ids: Set<string>) => void;
  sendToBack: (ids: Set<string>) => void;
  bringForward: (ids: Set<string>) => void;
  sendBackward: (ids: Set<string>) => void;
  groupSelected: () => void;
  ungroupSelected: () => void;
  addElement: (el: ElementType) => void;
  addElements: (els: ElementType[]) => void;
  updateElement: <T extends Partial<ElementType>>(
    id: string,
    changes: Partial<T>,
  ) => void;
  updateElements: (updates: Map<string, Partial<ElementType>>) => void;
  removeElement: (id: string) => void;
  removeSelectedElements: () => void;
}

export interface ElementStore extends SelectionStore, ElementActions {
  elementSync: ElementSync | null;
  yElements: Y.Map<ElementType> | null;
}

const getMaxZIndex = (elements: Iterable<{ zIndex?: number }>) => {
  let maxZIndex = -1;
  for (const element of elements)
    if (getElementZIndex(element) > maxZIndex)
      maxZIndex = getElementZIndex(element);
  return maxZIndex;
};

export const createElementActions = (
  set: StoreApi<ElementStore>["setState"],
  get: StoreApi<ElementStore>["getState"],
): ElementActions => {
  const updateOrder = (ids: Set<string>, direction: ElementOrder) => {
    const { yElements, elements, updateElements } = get();
    if (!yElements || !ids.size) return;
    const updates = getElementOrderUpdates({ elements, ids, direction });
    if (updates.size) updateElements(updates);
  };

  return {
    bringToFront: (ids) => updateOrder(ids, "front"),
    sendToBack: (ids) => updateOrder(ids, "back"),
    bringForward: (ids) => updateOrder(ids, "forward"),
    sendBackward: (ids) => updateOrder(ids, "backward"),

    groupSelected: () => {
      const { selectedIds, elements, yElements } = get();
      if (!yElements) return;
      const groupingState = getGroupingSelectionState(elements, selectedIds);
      if (!groupingState.canGroup) return;
      const groupId = generateId();

      yElements.doc?.transact(() => {
        selectedIds.forEach((id) => {
          const current = yElements.get(id);
          if (!current) return;
          yElements.set(id, { ...current, groupId });
        });
      });
      set({ selectedIds: new Set(selectedIds) });
    },

    ungroupSelected: () => {
      const { selectedIds, elements, yElements } = get();
      if (!yElements || !selectedIds.size) return;
      const groupingState = getGroupingSelectionState(elements, selectedIds);
      if (!groupingState.canUngroup) return;

      yElements.doc?.transact(() => {
        yElements.forEach((element, id) => {
          if (
            !element.groupId ||
            !groupingState.selectedGroupIds.has(element.groupId)
          )
            return;
          const { groupId: _groupId, ...rest } = element;
          yElements.set(id, rest as ElementType);
        });
      });
    },

    addElement: (element) => {
      const yElements = get().yElements;
      if (!yElements) return;
      const maxZIndex = getMaxZIndex(yElements.values());
      yElements.set(element.id, { ...element, zIndex: maxZIndex + 1 });
    },

    addElements: (elements) => {
      const yElements = get().yElements;
      if (!yElements) return;
      const maxZIndex = getMaxZIndex(yElements.values());
      yElements.doc?.transact(() => {
        elements.forEach((element, index) =>
          yElements.set(element.id, {
            ...element,
            zIndex: maxZIndex + 1 + index,
          }),
        );
      });
    },

    updateElement: (id, changes) => {
      const yElements = get().yElements;
      const current = yElements?.get(id);
      if (!current) return;
      yElements!.set(id, { ...current, ...changes });
    },

    updateElements: (updates) => {
      const yElements = get().yElements;
      if (!yElements) return;
      yElements.doc?.transact(() => {
        updates.forEach((changes, id) => {
          const current = yElements.get(id);
          if (!current) return;
          yElements.set(id, { ...current, ...changes } as ElementType);
        });
      });
    },

    removeElement: (id) => {
      get().elementSync?.remove(id);
      get().deselect(id);
    },

    removeSelectedElements: () => {
      const { selectedIds, yElements, elements, elementSync } = get();
      if (!yElements || !elementSync || !selectedIds.size) return;
      const effectiveIds = expandIdsWithGroups(elements, selectedIds);
      if (!effectiveIds.size) return;

      yElements.doc?.transact(() => {
        effectiveIds.forEach((id) => elementSync.remove(id));
      });
      set({ selectedIds: new Set() });
    },
  };
};
