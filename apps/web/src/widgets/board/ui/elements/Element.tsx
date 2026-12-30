"use client";

import type { BaseElementProps, ElementType } from "../../model";

import { CircleElement } from "./CircleElement";
import { DrawElement } from "./DrawElement";
import { ImageElement } from "./ImageElement";
import { RectElement } from "./RectElement";
import { TextElement } from "./TextElement";

interface ElementProps {
  element: ElementType;
  canEdit: boolean;
  visible: boolean;
  onPointerDown: BaseElementProps["onPointerDown"];
  onTouchStart: BaseElementProps["onTouchStart"];
}

export function Element({
  element,
  canEdit,
  visible,
  onPointerDown,
  onTouchStart,
}: ElementProps) {
  const commonProps = {
    visible,
    listening: visible,
    onPointerDown,
    onTouchStart,
  } satisfies BaseElementProps;

  switch (element.type) {
    case "image":
      return (
        <ImageElement
          key={element.id}
          {...commonProps}
          element={element}
          canEdit={canEdit}
        />
      );
    case "rect":
      return (
        <RectElement
          key={element.id}
          {...commonProps}
          element={element}
          canEdit={canEdit}
        />
      );
    case "circle":
      return (
        <CircleElement
          key={element.id}
          {...commonProps}
          element={element}
          canEdit={canEdit}
        />
      );
    case "draw":
      return (
        <DrawElement
          key={element.id}
          {...commonProps}
          element={element}
          canEdit={canEdit}
        />
      );
    case "text":
      return (
        <TextElement
          key={element.id}
          {...commonProps}
          element={element}
          canEdit={canEdit}
        />
      );
    default:
      const _: never = element;
      return _;
  }
}
