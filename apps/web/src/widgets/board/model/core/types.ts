import type { HocuspocusProvider, WebSocketStatus } from "@hocuspocus/provider";
import type { Layer } from "konva/lib/Layer";
import type { Line } from "konva/lib/shapes/Line";
import type { Rect } from "konva/lib/shapes/Rect";
import type { Transformer } from "konva/lib/shapes/Transformer";
import type { Stage } from "konva/lib/Stage";
import type * as Y from "yjs";

import type { Tool } from "@/shared/constants";

import type {
  AwarenessMap,
  ElementType,
  GlobalsState,
  Viewport,
} from "../types";

import type { ElementStore } from "./elementActions";

export type ImageUploadState = {
  status: "uploading" | "failed";
  error?: string;
};

export interface BoardState extends ElementStore {
  provider: HocuspocusProvider | null;
  yGlobals: Y.Map<unknown> | null;
  undoManager: Y.UndoManager | null;

  stage: Stage | null;
  setStage: (stage: Stage | null) => void;
  contentLayer: Layer | null;
  setContentLayer: (layer: Layer | null) => void;
  transformer: Transformer | null;
  setTransformer: (transformer: Transformer | null) => void;
  selectionRect: Rect | null;
  setSelectionRect: (rect: Rect | null) => void;
  eraserLine: Line | null;
  setEraserLine: (line: Line | null) => void;

  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;

  orderedIds: string[];
  elements: Map<string, ElementType>;
  globals: GlobalsState;
  awareness: AwarenessMap;
  clientID: number;

  imageRevision: number;
  imageUploads: Record<string, ImageUploadState>;
  setImageUploadState: (id: string, state: ImageUploadState) => void;
  clearImageUploadState: (id: string) => void;

  connectionStatus: WebSocketStatus;
  setConnectionStatus: (status: WebSocketStatus) => void;

  tool: Tool;
  setTool: (tool: Tool) => void;
  currentStrokeColor: string;
  setCurrentStrokeColor: (color: string) => void;
  currentStrokeWidth: number;
  setCurrentStrokeWidth: (width: number) => void;
  currentFillEnabled: boolean;
  setCurrentFillEnabled: (enabled: boolean) => void;
  currentFillColor: string;
  setCurrentFillColor: (color: string) => void;

  modifiers: { space: boolean; ctrl: boolean; shift: boolean; alt: boolean };
  setModifiers: (modifiers: {
    space?: boolean;
    ctrl?: boolean;
    shift?: boolean;
    alt?: boolean;
  }) => void;

  viewport: Viewport;
  updateViewport: (updates: Partial<Viewport>) => void;

  setGlobal: (key: string, value: unknown) => void;
  reset: () => void;
}
