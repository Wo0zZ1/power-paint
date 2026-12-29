import type { ElementType } from "../types";

const ELLIPSE_SAMPLES = 48;
const cache = new WeakMap<ElementType, ReturnType<typeof calculateBounds>>();

const calculateBounds = (element: ElementType) => {
  let minX = element.x;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const angle = (element.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const include = (x: number, y: number) => {
    const rotatedX = element.x + x * cos - y * sin;
    const rotatedY = element.y + x * sin + y * cos;
    minX = Math.min(minX, rotatedX);
    minY = Math.min(minY, rotatedY);
    maxX = Math.max(maxX, rotatedX);
    maxY = Math.max(maxY, rotatedY);
  };

  switch (element.type) {
    case "image":
    case "rect":
    case "text":
      include(0, 0);
      include(element.width, 0);
      include(element.width, element.height);
      include(0, element.height);
      break;
    case "circle":
      for (let index = 0; index < ELLIPSE_SAMPLES; index++) {
        const angle = (index / ELLIPSE_SAMPLES) * Math.PI * 2;
        include(
          element.width / 2 + Math.cos(angle) * (element.width / 2),
          element.height / 2 + Math.sin(angle) * (element.height / 2),
        );
      }
      break;
    case "draw":
      if (!element.points.length) include(0, 0);
      for (let index = 0; index < element.points.length; index += 2)
        include(element.points[index], element.points[index + 1]);
      break;
    default:
      const _: never = element;
  }

  return { minX, minY, maxX, maxY };
};

export const getElementBounds = (element: ElementType) => {
  const cached = cache.get(element);
  if (cached) return cached;
  const bounds = calculateBounds(element);
  cache.set(element, bounds);
  return bounds;
};
