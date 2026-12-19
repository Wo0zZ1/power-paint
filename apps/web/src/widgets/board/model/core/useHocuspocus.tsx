import { HocuspocusProvider, WebSocketStatus } from "@hocuspocus/provider";
import { useEffect } from "react";
import { UndoManager } from "yjs";

import { DEFAULT_CAPTURE_TIMEOUT } from "@/shared/constants";

import {
  type UserAwareness,
  type AwarenessMap,
  type AwarenessState,
  type ElementType,
} from "../types";

import { useBoardStore } from "./useBoardStore";

interface UseHocuspocusProps {
  userAwareness: UserAwareness;
  boardId: string;
}

const normalizeElement = (element: ElementType): ElementType => ({
  ...element,
  zIndex: element.zIndex ?? 0,
});

export const useHocuspocus = ({
  userAwareness,
  boardId,
}: UseHocuspocusProps) => {
  useEffect(() => {
    useBoardStore.setState({ connectionStatus: WebSocketStatus.Connecting });

    const url = new URL(process.env.NEXT_PUBLIC_WS_URL!, window.location.href);
    url.searchParams.set("board", boardId);
    const provider = new HocuspocusProvider({
      url: url.toString(),
      name: boardId,
      onStatus: ({ status }: { status: WebSocketStatus }) => {
        useBoardStore.setState({ connectionStatus: status });
      },
    });

    const ydoc = provider.document;
    const yElements = ydoc.getMap<ElementType>("elements");
    const yGlobals = ydoc.getMap("globals");

    // Сохраняем Yjs-ссылки в стор
    useBoardStore.setState({ provider, yElements, yGlobals });

    // ── Синхронизация элементов ──
    const onElementsChange = () => {
      const normalizedElements = new Map(
        Array.from(yElements, ([id, element]) => [
          id,
          normalizeElement(element),
        ]),
      );

      useBoardStore.setState({ elements: normalizedElements });
    };
    yElements.observe(onElementsChange);
    onElementsChange();

    // ── Синхронизация глобальных настроек ──
    const onGlobalsChange = () => {
      const bg = yGlobals.get("backgroundColor") as string | undefined;
      useBoardStore.setState({
        globals: { backgroundColor: bg || "#ffffff" },
      });
    };
    yGlobals.observe(onGlobalsChange);
    onGlobalsChange();

    // ── Awareness: сообщаем остальным, кто мы ──
    provider.setAwarenessField("user", userAwareness);
    provider.setAwarenessField("cursor", null);
    useBoardStore.setState({ clientID: provider.awareness?.clientID });

    // ── Undo / Redo ──
    const undoManager = new UndoManager([yElements, yGlobals], {
      captureTimeout: DEFAULT_CAPTURE_TIMEOUT,
    });

    const updateUndoRedoState = () => {
      useBoardStore.setState({
        canUndo: undoManager.undoStack.length > 0,
        canRedo: undoManager.redoStack.length > 0,
      });
    };

    undoManager.on("stack-item-added", updateUndoRedoState);
    undoManager.on("stack-item-popped", updateUndoRedoState);
    useBoardStore.setState({ undoManager });

    const onAwarenessChange = () => {
      const states = provider.awareness?.getStates();

      const others = new Map() as AwarenessMap;
      states?.forEach((state, clientId) => {
        others.set(clientId, state as AwarenessState);
      });
      useBoardStore.setState({ awareness: others });
    };
    provider.awareness?.on("change", onAwarenessChange);

    return () => {
      yElements.unobserve(onElementsChange);
      yGlobals.unobserve(onGlobalsChange);
      undoManager.off("stack-item-added", updateUndoRedoState);
      undoManager.off("stack-item-popped", updateUndoRedoState);
      undoManager.destroy();
      provider.awareness?.off("change", onAwarenessChange);
      provider.destroy();
      useBoardStore.getState().reset();
    };
  }, [boardId, userAwareness]);
};
