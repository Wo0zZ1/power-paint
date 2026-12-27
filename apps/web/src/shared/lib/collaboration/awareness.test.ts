import { filterBlockPresence } from "./awareness";
import type { CollaborationAwarenessState } from "./types";

const state = (
  blockId: string | null,
  updatedAt: number,
  pageId = "page-1",
): CollaborationAwarenessState => ({
  user: { id: "user", name: ["User"], image: null, color: "#000000" },
  activity: {
    resourceId: "notebook-1",
    pageId,
    blockId,
    source: "focus",
    updatedAt,
  },
});

describe("filterBlockPresence", () => {
  test("Оставляет только других участников того же свежего блока", () => {
    const states: Map<number, CollaborationAwarenessState> = new Map([
      [1, state("block-1", 1000)],
      [2, state("block-1", 1000)],
      [3, state("block-1", 1000, "page-2")],
      [4, state("block-1", -60_000)],
      [5, state("block-2", 1000)],
    ]);

    expect(
      Array.from(
        filterBlockPresence({
          states,
          clientId: 1,
          resourceId: "notebook-1",
          pageId: "page-1",
          blockId: "block-1",
          now: 1000,
        }).keys(),
      ),
    ).toEqual([2]);
  });
});
