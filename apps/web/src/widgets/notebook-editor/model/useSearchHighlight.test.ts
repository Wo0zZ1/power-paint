import { renderHook } from "@testing-library/react";

import type { PageMatch } from "@/entities/notebook-page";

import { useSearchHighlight } from "./useSearchHighlight";

jest.mock("@tiptap/y-tiptap", () => ({
  ySyncPluginKey: {
    getState: () => ({ binding: { doc: {}, type: {}, mapping: {} } }),
  },
  relativePositionToAbsolutePosition: () => 1,
}));
jest.mock("yjs", () => ({ decodeRelativePosition: () => ({}) }));

test("Подсветка создаёт CSS-правило Custom Highlight и очищает его при снятии", () => {
  const textNode = document.createTextNode("Hello needle world");
  document.body.appendChild(textNode);
  const set = jest.fn();
  const remove = jest.fn();
  const originalHighlights = CSS.highlights;
  const originalHighlight = globalThis.Highlight;
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;
  const originalScrollBy = window.scrollBy;

  Object.defineProperty(CSS, "highlights", {
    configurable: true,
    value: { set, delete: remove },
  });
  Object.defineProperty(globalThis, "Highlight", {
    configurable: true,
    value: class Highlight {
      constructor(public readonly range: Range) {}
    },
  });
  globalThis.requestAnimationFrame = (callback) => {
    callback(0);
    return 1;
  };
  globalThis.cancelAnimationFrame = () => undefined;
  window.scrollBy = jest.fn();

  const editor = {
    isDestroyed: false,
    state: {
      doc: {
        content: { size: 100 },
        textBetween: () => "needle",
      },
    },
    view: {
      domAtPos: (position: number) => ({
        node: textNode,
        offset: position - 1,
      }),
    },
    on: jest.fn(),
    off: jest.fn(),
  };
  const hit: PageMatch = {
    pageId: "page",
    title: "Title",
    before: "Hello ",
    match: "needle",
    after: " world",
    anchor: "AAAA",
  };

  const originalRangeRect = Range.prototype.getBoundingClientRect;
  Range.prototype.getBoundingClientRect = () =>
    ({ top: 10, left: 0 }) as DOMRect;

  try {
    const { unmount } = renderHook(() =>
      useSearchHighlight(editor as never, hit),
    );
    const style = document.querySelector("style[data-notebook-highlight]");

    expect(style).not.toBeNull();
    expect(style?.textContent).toContain("::highlight(notebook-match)");
    expect(set).toHaveBeenCalledTimes(1);

    unmount();
    expect(document.querySelector("style[data-notebook-highlight]")).toBeNull();
    expect(remove).toHaveBeenCalledWith("notebook-match");
  } finally {
    Range.prototype.getBoundingClientRect = originalRangeRect;
    Object.defineProperty(CSS, "highlights", {
      configurable: true,
      value: originalHighlights,
    });
    Object.defineProperty(globalThis, "Highlight", {
      configurable: true,
      value: originalHighlight,
    });
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancelRaf;
    window.scrollBy = originalScrollBy;
    textNode.remove();
  }
});
