import { Hocuspocus } from "@hocuspocus/server";
import type { onChangePayload, afterUnloadDocumentPayload } from "@hocuspocus/server";

import { IDLE_SAVE_MS, MAX_SAVE_MS, saveDelay, staggerSaves } from "./staggerSaves";

test("Слоты распределены по времени и укладываются в максимальное ожидание", () => {
  const delays = Array.from({ length: 67 }, (_, i) => saveDelay(String(i), 5000));
  expect(Math.min(...delays)).toBeGreaterThanOrEqual(IDLE_SAVE_MS);
  expect(Math.max(...delays)).toBeLessThan(MAX_SAVE_MS);
  expect(new Set(delays.map(delay => Math.floor(delay / 1000))).size).toBeGreaterThan(6);
});

test("Сохраняет текущий снимок один раз, выгруженный документ не трогает", async () => {
  jest.useFakeTimers();
  try {
    const instance = new Hocuspocus();
    const extension = staggerSaves();
    const save = jest.fn();
    for (const documentName of ["one", "two"]) {
      await instance.debouncer.debounce("onStoreDocument-" + documentName, save, 10000, 10000);
      const payload = { instance, documentName } as onChangePayload;
      await extension.onChange!(payload);
      await extension.onChange!(payload);
    }
    await extension.afterUnloadDocument!({ documentName: "two" } as afterUnloadDocumentPayload);
    await jest.advanceTimersByTimeAsync(9999);
    expect(save).toHaveBeenCalledTimes(1);
    expect(instance.debouncer.isDebounced("onStoreDocument-one")).toBe(false);
    expect(instance.debouncer.isDebounced("onStoreDocument-two")).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});
