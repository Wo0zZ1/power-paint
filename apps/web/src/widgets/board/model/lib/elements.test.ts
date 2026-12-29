jest.mock("konva", () => ({ Rect: jest.fn() }));

import {
  createCircle,
  createDraw,
  createImage,
  createRect,
  createText,
  type ElementType,
} from "../types";

import { getElementsBounds } from "./elements";
import {
  getEllipseContourPoints,
  getRectCornerPoints,
  getStrokePoints,
  getTextCornerPoints,
} from "./selection";

const previousBounds = (elements: ElementType[]) => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  elements.forEach((element) => {
    let elementMinX = element.x;
    let elementMinY = Infinity;
    let elementMaxX = -Infinity;
    let elementMaxY = -Infinity;
    let points: { x: number; y: number }[] = [];
    switch (element.type) {
      case "image":
      case "rect":
        points = getRectCornerPoints(element);
        break;
      case "circle":
        points = getEllipseContourPoints(element);
        break;
      case "text":
        points = getTextCornerPoints(element);
        break;
      case "draw":
        points = getStrokePoints(element);
        break;
    }
    if (!points.length) {
      elementMinY = element.y;
      elementMaxX = element.x;
      elementMaxY = element.y;
    } else {
      for (const point of points) {
        elementMinX = Math.min(elementMinX, point.x);
        elementMinY = Math.min(elementMinY, point.y);
        elementMaxX = Math.max(elementMaxX, point.x);
        elementMaxY = Math.max(elementMaxY, point.y);
      }
    }
    minX = Math.min(minX, elementMinX);
    minY = Math.min(minY, elementMinY);
    maxX = Math.max(maxX, elementMaxX);
    maxY = Math.max(maxY, elementMaxY);
  });
  return minX === Infinity ? null : { minX, minY, maxX, maxY };
};

test("сохраняет точные границы всех типов при чтении итератора", () => {
  const elements: ElementType[] = [
    createRect({ x: 10, y: -20, width: 30, height: 40, rotation: 30 }),
    createCircle({ x: -50, y: 15, width: 80, height: 20, rotation: 25 }),
    createDraw({
      x: -5,
      y: 8,
      rotation: 17,
      points: Array.from({ length: 2000 }, (_, index) => index - 1000),
    }),
    createText({ x: 40, y: 50, width: 120, height: 30, rotation: -45 }),
    createImage({
      imageUrl: "https://example.com/image.png",
      x: -100,
      y: -80,
      width: 20,
      height: 60,
      rotation: 90,
    }),
    createDraw({ x: 8, y: 9, points: [] }),
  ];

  const iterable: Iterable<ElementType> = {
    [Symbol.iterator]: () => elements.values(),
  };
  const empty: Iterable<ElementType> = {
    [Symbol.iterator]: () => [].values(),
  };

  expect(getElementsBounds(iterable)).toEqual(previousBounds(elements));
  expect(getElementsBounds(empty)).toBeNull();
});
