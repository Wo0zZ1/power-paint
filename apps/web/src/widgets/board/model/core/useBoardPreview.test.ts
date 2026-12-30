import { renderHook } from "@testing-library/react";

import { generateBothPreviews } from "../lib";

import { useBoardPreview } from "./useBoardPreview";
import { useBoardStore } from "./useBoardStore";

jest.mock("@/shared/lib/theme", () => ({
  useTheme: () => ({ resolvedTheme: "light" }),
}));
jest.mock("../lib", () => ({
  generateBothPreviews: jest.fn(() => ({
    lightPreview: "light",
    darkPreview: "dark",
  })),
}));
jest.mock("./useBoardStore", () => ({
  useBoardStore: {
    getState: () => ({ contentLayer: {} }),
    subscribe: jest.fn(() => jest.fn()),
  },
}));

const originalFetch = global.fetch;
beforeEach(() => {
  jest.useFakeTimers();
  global.fetch = jest.fn().mockResolvedValue({ ok: true });
});
afterEach(() => {
  global.fetch = originalFetch;
  jest.useRealTimers();
  jest.clearAllMocks();
});

test("в простое и при движении курсора превью не пересоздаются, загрузка картинки обновляет обе темы", async () => {
  const { unmount } = renderHook(() =>
    useBoardPreview({ boardId: "board", canEdit: true }),
  );
  const subscription = jest.mocked(useBoardStore.subscribe);
  const change = subscription.mock.calls[0][0];
  const previous = useBoardStore.getState();
  await jest.advanceTimersByTimeAsync(20000);
  expect(global.fetch).toHaveBeenCalledTimes(2);
  change({ ...previous, awareness: new Map() }, previous);
  await jest.advanceTimersByTimeAsync(60000);
  expect(generateBothPreviews).toHaveBeenCalledTimes(1);
  change({ ...previous, imageRevision: 1 }, previous);
  await jest.advanceTimersByTimeAsync(20000);
  expect(global.fetch).toHaveBeenCalledTimes(4);
  unmount();
  expect(subscription.mock.results[0].value).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

test("читатель не подписывается на создание превью", async () => {
  renderHook(() => useBoardPreview({ boardId: "board", canEdit: false }));
  await jest.advanceTimersByTimeAsync(20000);
  expect(useBoardStore.subscribe).not.toHaveBeenCalled();
  expect(generateBothPreviews).not.toHaveBeenCalled();
});
