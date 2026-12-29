import Konva from "konva";

import {
  createCircle,
  createDraw,
  createImage,
  createRect,
  createText,
  type ElementType,
} from "../types";

import { getElementBounds } from "./elementBounds";
import { splitElementsByGroups } from "./grouping";
import { generateId } from "./utils";

export const getKonvaNodesFromLayer = (
  layer: Konva.Layer,
  ids: string[],
): Konva.Node[] => {
  return ids
    .map((id) => layer.findOne(`#${id}`))
    .filter((node) => !!node) as Konva.Node[];
};

export const getElements = (
  elements: ElementType[],
  ids: string[],
): ElementType[] => {
  return elements.filter((element) => ids.includes(element.id));
};

export const elementsToClipboard = (elements: ElementType[]): string => {
  return JSON.stringify({
    type: "power-paint-clipboard",
    elements,
  });
};

export const clipboardToElements = (
  clipboard: string,
): ElementType[] | null => {
  try {
    const parsed = JSON.parse(clipboard);
    if (
      parsed &&
      typeof parsed === "object" &&
      parsed.type === "power-paint-clipboard" &&
      Array.isArray(parsed.elements) &&
      parsed.elements.length > 0
    ) {
      return parsed.elements;
    }
  } catch {
    const textElement = createText({
      x: 0,
      y: 0,
      text: clipboard,
      fontSize: 24,
    });
    return [textElement];
  }
  return null;
};

export const elementsToImage = async (
  layer: Konva.Layer,
  elements: ElementType[],
  selectedIds: Set<string>,
  options?: {
    mimeType?: "image/png" | "image/jpeg";
    backgroundColor?: string;
  },
): Promise<Blob | null> => {
  if (elements.length === 0 || !layer) return null;

  const offscreenLayer = layer.clone({ listening: false });

  const nodesToRemove: Konva.Node[] = [];
  offscreenLayer.children?.forEach((node) => {
    if (!selectedIds.has(node.id())) {
      nodesToRemove.push(node);
    } else node.visible(true);
  });
  nodesToRemove.forEach((node) => node.destroy());

  const clientRect = offscreenLayer.getClientRect({ skipTransform: false });

  if (!clientRect || clientRect.width === 0 || clientRect.height === 0) {
    offscreenLayer.destroy();
    return null;
  }

  const padding = 0;
  const width = clientRect.width + padding * 2;
  const height = clientRect.height + padding * 2;

  const mimeType = options?.mimeType || "image/png";

  if (mimeType === "image/jpeg" || options?.backgroundColor) {
    const bgRect = new Konva.Rect({
      x: clientRect.x - padding,
      y: clientRect.y - padding,
      width,
      height,
      fill: options?.backgroundColor || "#ffffff",
    });
    offscreenLayer.add(bgRect);
    bgRect.moveToBottom();
  }

  try {
    const dataURL = offscreenLayer.toDataURL({
      x: clientRect.x - padding,
      y: clientRect.y - padding,
      width,
      height,
      pixelRatio: window.devicePixelRatio || 2,
      mimeType,
    });

    offscreenLayer.destroy();

    const response = await fetch(dataURL);
    return await response.blob();
  } catch (err) {
    console.error("Failed to convert elements to image:", err);
    offscreenLayer.destroy();
    return null;
  }
};

export const duplicateElements = (elements: ElementType[]): ElementType[] => {
  const groupIdMap = new Map<string, string>();

  splitElementsByGroups(elements).forEach((bucket) => {
    if (!bucket.groupId) return;
    groupIdMap.set(bucket.groupId, generateId());
  });

  return elements.map((element) => {
    const groupId = element.groupId
      ? groupIdMap.get(element.groupId)
      : undefined;
    const overrides = {
      ...element,
      groupId,
    };

    switch (element.type) {
      case "image":
        return createImage({ ...overrides, imageUrl: element.imageUrl });
      case "circle":
        return createCircle(overrides);
      case "rect":
        return createRect(overrides);
      case "draw":
        return createDraw(overrides);
      case "text":
        return createText(overrides);
      default:
        const _: never = element;
        return _;
    }
  });
};

export const getElementsBounds = (
  elements: Iterable<ElementType>,
): { minX: number; minY: number; maxX: number; maxY: number } | null => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const element of elements) {
    const bounds = getElementBounds(element);
    minX = Math.min(minX, bounds.minX);
    minY = Math.min(minY, bounds.minY);
    maxX = Math.max(maxX, bounds.maxX);
    maxY = Math.max(maxY, bounds.maxY);
  }

  if (minX === Infinity) return null;
  return { minX, minY, maxX, maxY };
};
