"use client";

import { useLayoutEffect, useState } from "react";

function createFrameCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
) {
  let frame: number | undefined;
  let pending: Args | undefined;

  function cancel() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    pending = undefined;
  }

  function flush() {
    const args = pending;
    cancel();
    if (args) callback(...args);
  }

  function schedule(...args: Args) {
    pending = args;
    frame ??= requestAnimationFrame(flush);
  }

  return {
    schedule: Object.assign(schedule, { flush, cancel }),
    setCallback(next: typeof callback) {
      callback = next;
    },
  };
}

export function useFlushableFrame<Args extends unknown[]>(
  callback: (...args: Args) => void,
) {
  const [frame] = useState(() => createFrameCallback(callback));

  useLayoutEffect(() => {
    frame.setCallback(callback);
  }, [callback, frame]);
  useLayoutEffect(() => frame.schedule.cancel, [frame]);

  return frame.schedule;
}

export const useThrottledCallback = <Args extends unknown[], Return = void>(
  callback: (...args: Args) => Return,
): ((...args: Args) => void) => useFlushableFrame(callback);
