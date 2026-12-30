import type { ElementType } from "../types";

const REMOTE_MOTION_DURATION_MS = 50;
const MOTION_KEYS = new Set(["x", "y", "rotation", "width", "height"]);

export interface RemoteMotionOptions {
  now?: () => number;
  requestFrame?: (callback: FrameRequestCallback) => number;
  cancelFrame?: (handle: number) => void;
}

interface Motion {
  from: ElementType;
  to: ElementType;
  startedAt: number;
}

const equal = (first: unknown, second: unknown): boolean => {
  if (!Array.isArray(first) || !Array.isArray(second))
    return Object.is(first, second);
  return (
    first.length === second.length &&
    first.every((value, index) => Object.is(value, second[index]))
  );
};

const canInterpolate = (from: ElementType, to: ElementType) => {
  if (from.type !== to.type) return false;
  const fromValues: Record<string, unknown> = { ...from };
  const toValues: Record<string, unknown> = { ...to };
  const keys = new Set([...Object.keys(fromValues), ...Object.keys(toValues)]);
  let moving = false;

  for (const key of keys) {
    const first = fromValues[key];
    const second = toValues[key];
    if (!MOTION_KEYS.has(key)) {
      if (!equal(first, second)) return false;
      continue;
    }
    if (equal(first, second)) continue;
    if (
      typeof first !== "number" ||
      typeof second !== "number" ||
      !Number.isFinite(first) ||
      !Number.isFinite(second)
    )
      return false;
    moving = true;
  }
  return moving;
};

const interpolate = (motion: Motion, now: number): ElementType => {
  const progress = Math.min(
    1,
    Math.max(0, (now - motion.startedAt) / REMOTE_MOTION_DURATION_MS),
  );
  const from: Record<string, unknown> = { ...motion.from };
  const to: Record<string, unknown> = { ...motion.to };
  const result: Partial<Pick<ElementType, "x" | "y" | "rotation">> & {
    width?: number;
    height?: number;
  } = {};
  for (const key of MOTION_KEYS) {
    const first = from[key];
    const second = to[key];
    if (typeof first !== "number" || typeof second !== "number") continue;
    const delta =
      key === "rotation"
        ? ((second - first + 540) % 360) - 180
        : second - first;
    Object.assign(result, { [key]: first + delta * progress });
  }
  return { ...motion.from, ...result };
};

export const createRemoteMotion = (
  notify: (id: string) => void,
  options: RemoteMotionOptions = {},
) => {
  const now = options.now ?? (() => performance.now());
  const requestFrame = options.requestFrame ?? requestAnimationFrame;
  const cancelFrame = options.cancelFrame ?? cancelAnimationFrame;
  const motions = new Map<string, Motion>();
  const previews = new Map<string, ElementType>();
  let frame: number | undefined;

  const onFrame = (timestamp: number) => {
    frame = undefined;
    for (const [id, motion] of motions) {
      if (timestamp - motion.startedAt >= REMOTE_MOTION_DURATION_MS) {
        motions.delete(id);
        previews.delete(id);
      } else previews.set(id, interpolate(motion, timestamp));
      notify(id);
    }
    if (motions.size) frame = requestFrame(onFrame);
  };

  const cancel = (id: string) => {
    motions.delete(id);
    previews.delete(id);
    if (!motions.size && frame !== undefined) {
      cancelFrame(frame);
      frame = undefined;
    }
  };

  return {
    get: (id: string) => previews.get(id),
    set(id: string, from: ElementType, to: ElementType) {
      if (!canInterpolate(from, to)) {
        cancel(id);
        return false;
      }
      const timestamp = now();
      const current = motions.get(id);
      const start = current ? interpolate(current, timestamp) : from;
      motions.set(id, { from: start, to, startedAt: timestamp });
      previews.set(id, start);
      frame ??= requestFrame(onFrame);
      return true;
    },
    cancel,
    destroy() {
      if (frame !== undefined) cancelFrame(frame);
      frame = undefined;
      motions.clear();
      previews.clear();
    },
  };
};
