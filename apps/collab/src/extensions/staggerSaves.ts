import type { Extension } from "@hocuspocus/server";
import { createHash } from "node:crypto";

export const IDLE_SAVE_MS = 1000;
export const MAX_SAVE_MS = 10000;
const PERIOD_MS = MAX_SAVE_MS - IDLE_SAVE_MS;

export const saveDelay = (name: string, now: number) => {
  const phase = createHash("sha256").update(name).digest().readUInt32BE(4) % PERIOD_MS;
  return IDLE_SAVE_MS + (phase + PERIOD_MS - ((now + IDLE_SAVE_MS) % PERIOD_MS)) % PERIOD_MS;
};

export const staggerSaves = (): Extension => {
  const timers = new Map<string, NodeJS.Timeout>();

  return {
    async onChange({ instance, documentName }) {
      if (timers.has(documentName)) return;
      // Тот же ключ, что и при отключении последнего клиента в Hocuspocus 3.4.
      const key = "onStoreDocument-" + documentName;
      const timer = setTimeout(async () => {
        timers.delete(documentName);
        if (instance.debouncer.isCurrentlyExecuting(key)) return;
        try {
          await instance.debouncer.executeNow(key);
        } catch (error) {
          console.error("Scheduled document save failed", error);
        }
      }, saveDelay(documentName, Date.now()));
      timers.set(documentName, timer.unref());
    },

    async afterUnloadDocument({ documentName }) {
      clearTimeout(timers.get(documentName));
      timers.delete(documentName);
    },
  };
};
