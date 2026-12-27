export const CURSOR_INTERVAL_MS = 50;

export const createCursorSender = <Point>(send: (point: Point) => void) => {
  let lastSent = -Infinity;
  let latest: Point;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    const now = performance.now();
    const remaining = lastSent + CURSOR_INTERVAL_MS - now;
    if (remaining > 0) {
      timer = setTimeout(flush, Math.ceil(remaining));
      return;
    }
    timer = undefined;
    lastSent = now;
    send(latest);
  };

  return {
    move(point: Point) {
      latest = point;
      if (timer === undefined) flush();
    },
    cancel() {
      clearTimeout(timer);
      timer = undefined;
      lastSent = -Infinity;
    },
  };
};
