import { act, renderHook } from "@testing-library/react";

import { useKeyboardInset } from "./useKeyboardInset";

test("Закрепляет панель над клавиатурой только при сенсорном вводе и убирает подписки", () => {
  const viewport = Object.assign(new EventTarget(), {
    height: 800,
    offsetTop: 0,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    value: 800,
  });
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: viewport,
  });
  const media = Object.assign(new EventTarget(), { matches: true });
  window.matchMedia = jest.fn().mockReturnValue(media);
  const remove = jest.spyOn(viewport, "removeEventListener");
  const { result, unmount } = renderHook(useKeyboardInset);
  expect(result.current).toBeNull();
  act(() => {
    viewport.height = 500;
    viewport.dispatchEvent(new Event("resize"));
  });
  expect(result.current).toBe(300);
  act(() => {
    media.matches = false;
    media.dispatchEvent(new Event("change"));
  });
  expect(result.current).toBeNull();
  unmount();
  expect(remove).toHaveBeenCalledWith("resize", expect.any(Function));
});
