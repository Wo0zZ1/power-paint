import { WebSocketStatus } from "@hocuspocus/provider";
import { create } from "zustand";

import { createElementActions } from "./elementActions";
import { createSelectionActions } from "./selectionActions";
import type { BoardState } from "./types";

export const useBoardStore = create<BoardState>((set, get) => ({
  provider: null,
  yElements: null,
  yGlobals: null,
  undoManager: null,

  stage: null,
  setStage: (stage) => set({ stage }),
  contentLayer: null,
  setContentLayer: (layer) => set({ contentLayer: layer }),
  transformer: null,
  setTransformer: (transformer) => set({ transformer }),
  selectionRect: null,
  setSelectionRect: (rect) => set({ selectionRect: rect }),
  eraserLine: null,
  setEraserLine: (line) => set({ eraserLine: line }),

  canUndo: false,
  canRedo: false,
  undo: () => {
    get().elementSync?.flush();
    get().undoManager?.undo();
  },
  redo: () => {
    get().elementSync?.flush();
    get().undoManager?.redo();
  },

  elementSync: null,
  orderedIds: [],
  elements: new Map(),
  globals: { backgroundColor: "#ffffff" },
  awareness: new Map(),
  clientID: 0,

  imageRevision: 0,
  imageUploads: {},
  setImageUploadState: (id, state) =>
    set((current) => ({
      imageUploads: {
        ...current.imageUploads,
        [id]: state,
      },
    })),
  clearImageUploadState: (id) =>
    set((current) => {
      if (!(id in current.imageUploads)) return current;
      const { [id]: _removed, ...rest } = current.imageUploads;
      return { imageUploads: rest };
    }),

  connectionStatus: WebSocketStatus.Connecting,
  setConnectionStatus: (status) => set({ connectionStatus: status }),

  tool: "select",
  setTool: (tool) => set({ tool }),
  currentStrokeColor: "#000000",
  setCurrentStrokeColor: (color) => set({ currentStrokeColor: color }),
  currentStrokeWidth: 5,
  setCurrentStrokeWidth: (width) => set({ currentStrokeWidth: width }),
  currentFillEnabled: false,
  setCurrentFillEnabled: (enabled) => set({ currentFillEnabled: enabled }),
  currentFillColor: "#000000",
  setCurrentFillColor: (color) => set({ currentFillColor: color }),

  modifiers: { space: false, ctrl: false, shift: false, alt: false },
  setModifiers: (modifiers) =>
    set({ modifiers: { ...get().modifiers, ...modifiers } }),

  viewport: { x: 0, y: 0, scale: 1 },
  updateViewport: (updates) =>
    set((state) => ({ viewport: { ...state.viewport, ...updates } })),

  ...createSelectionActions(set),
  ...createElementActions(set, get),

  setGlobal: (key, value) => {
    get().yGlobals?.set(key, value);
  },

  reset: () =>
    set({
      provider: null,
      yElements: null,
      yGlobals: null,
      undoManager: null,
      canUndo: false,
      canRedo: false,
      elementSync: null,
      orderedIds: [],
      elements: new Map(),
      globals: { backgroundColor: "#ffffff" },
      awareness: new Map(),
      imageRevision: 0,
      imageUploads: {},
    }),
}));
