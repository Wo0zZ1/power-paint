import { renderHook } from "@testing-library/react";

import { useFlushableFrame } from "./useThrottledCallback";

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

test("последнее движение применяется до окончания жеста и не повторяется в следующем кадре", () => {
  const callback = jest.fn();
  const { result } = renderHook(() => useFlushableFrame(callback));
  for (let x = 0; x <= 100; x++) result.current(x);
  expect(jest.getTimerCount()).toBe(1);
  result.current.flush();
  expect(callback).toHaveBeenCalledWith(100);
  jest.advanceTimersByTime(20);
  expect(callback).toHaveBeenCalledTimes(1);
});

test("очередь использует свежий обработчик и очищается при размонтировании", () => {
  const first = jest.fn();
  const latest = jest.fn();
  const { result, rerender, unmount } = renderHook(
    (callback) => useFlushableFrame(callback),
    { initialProps: first },
  );
  result.current(1);
  rerender(latest);
  jest.advanceTimersByTime(20);
  expect(first).not.toHaveBeenCalled();
  expect(latest).toHaveBeenCalledWith(1);
  result.current(2);
  unmount();
  jest.advanceTimersByTime(20);
  expect(latest).toHaveBeenCalledTimes(1);
});
