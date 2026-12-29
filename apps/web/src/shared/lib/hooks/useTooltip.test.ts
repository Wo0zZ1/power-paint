import { act, renderHook } from "@testing-library/react";

import { useTooltip } from "./useTooltip";

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

test("повторный hover использует один таймер, уход отменяет ожидание", () => {
  const { result } = renderHook(() => useTooltip(500));

  act(() => {
    result.current.handleMouseEnter();
    result.current.handleMouseEnter();
  });
  expect(jest.getTimerCount()).toBe(1);

  act(() => result.current.handleMouseLeave());
  expect(jest.getTimerCount()).toBe(0);
  act(() => jest.advanceTimersByTime(500));
  expect(result.current.tooltipOpen).toBe(false);
});

test("размонтирование отменяет отложенное открытие", () => {
  const { result, unmount } = renderHook(() => useTooltip(500));

  act(() => result.current.handleMouseEnter());
  expect(jest.getTimerCount()).toBe(1);
  unmount();

  expect(jest.getTimerCount()).toBe(0);
});
