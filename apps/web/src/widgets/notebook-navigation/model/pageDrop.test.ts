import type { NotebookPage } from "@power-paint/contracts";

import { dropPlacement, planPageDrop } from "./pageDrop";
import { pageTree } from "./pageTree";

const makePage = (
  id: string,
  position: number,
  parentId: string | null = null,
): NotebookPage =>
  ({
    id,
    title: id,
    position,
    parentId,
    notebookId: "nb-1",
    revision: 1,
  }) as NotebookPage;

// A(1) -> A1(2), A2(3) -> A2x(4); B(5) -> B1(6); C(7)
const fixture = () => [
  makePage("A", 1),
  makePage("A1", 2, "A"),
  makePage("A2", 3, "A"),
  makePage("A2x", 4, "A2"),
  makePage("B", 5),
  makePage("B1", 6, "B"),
  makePage("C", 7),
];

const siblingIds = (pages: NotebookPage[], parentId: string | null) =>
  pageTree(pages)
    .filter(({ page }) => (page.parentId ?? null) === parentId)
    .map(({ page }) => page.id);

describe("зоны перетаскивания строки страницы", () => {
  it.each([
    [0, 100, "before"],
    [29, 100, "before"],
    [30, 100, "inside"],
    [50, 100, "inside"],
    [70, 100, "inside"],
    [71, 100, "after"],
    [100, 100, "after"],
  ] as const)(
    "смещение %i при высоте %i даёт %s",
    (offset, height, expected) => {
      expect(dropPlacement(offset, height)).toBe(expected);
    },
  );
});

describe("план перемещения страницы в дереве", () => {
  it.each([
    ["A2", { targetId: "A1", placement: "before" }, ["A2", "A1"], "A"],
    ["A1", { targetId: "A2", placement: "after" }, ["A2", "A1"], "A"],
    ["A1", { targetId: "A", placement: "inside" }, ["A2", "A1"], "A"],
  ] as const)(
    "переставляет %s среди соседей без смены родителя",
    (draggedId, target, expectedSiblings, parentId) => {
      const plan = planPageDrop(fixture(), draggedId, target);
      expect(plan).not.toBeNull();
      expect(plan!.parentId).toBe(parentId);
      expect(plan!.parentChanged).toBe(false);
      expect(plan!.orderChanged).toBe(true);
      expect(siblingIds(plan!.ordered, parentId)).toEqual(expectedSiblings);
    },
  );

  it.each([
    ["A1", { targetId: "A2", placement: "before" }],
    ["A2", { targetId: "A1", placement: "after" }],
    ["A2", { targetId: "A", placement: "inside" }],
    ["A", { targetId: "A", placement: "inside" }],
    ["A", { targetId: "A", placement: "before" }],
    ["missing", { targetId: "A", placement: "inside" }],
    ["A", { targetId: "missing", placement: "inside" }],
  ] as const)(
    "не делает запрос для no-op или битой цели %s",
    (draggedId, target) => {
      expect(planPageDrop(fixture(), draggedId, target)).toBeNull();
    },
  );

  it.each([
    ["B1", { targetId: "A", placement: "inside" }, "A", ["A1", "A2", "B1"], 1],
    ["C", { targetId: "A1", placement: "before" }, "A", ["C", "A1", "A2"], 1],
    ["C", { targetId: "A2", placement: "after" }, "A", ["A1", "A2", "C"], 1],
    [
      "A1",
      { targetId: "B", placement: "before" },
      null,
      ["A", "A1", "B", "C"],
      0,
    ],
    [
      "A1",
      { targetId: "C", placement: "after" },
      null,
      ["A", "B", "C", "A1"],
      0,
    ],
  ] as const)(
    "переносит %s в нового родителя на заданное место",
    (draggedId, target, expectedParent, expectedSiblings, expectedDepth) => {
      const pages = fixture();
      const plan = planPageDrop(pages, draggedId, target)!;
      expect(plan.parentChanged).toBe(true);
      expect(plan.parentId).toBe(expectedParent);
      const rows = pageTree(plan.ordered);
      const row = rows.find((item) => item.page.id === draggedId)!;
      expect(row.depth).toBe(expectedDepth);
      expect(siblingIds(plan.ordered, expectedParent)).toEqual(
        expectedSiblings,
      );
    },
  );

  it("не требует reorder, если смена только parentId уже даёт нужный порядок соседей", () => {
    const plan = planPageDrop(fixture(), "C", {
      targetId: "A",
      placement: "inside",
    })!;
    expect(plan.parentChanged).toBe(true);
    expect(plan.orderChanged).toBe(false);
    expect(plan.parentId).toBe("A");
  });

  it("отклоняет перенос предка в потомка и в собственную ветку", () => {
    const pages = fixture();
    expect(
      planPageDrop(pages, "A", { targetId: "A2x", placement: "inside" }),
    ).toBeNull();
    expect(
      planPageDrop(pages, "A", { targetId: "A2", placement: "after" }),
    ).toBeNull();
    expect(
      planPageDrop(pages, "A2", { targetId: "A2x", placement: "before" }),
    ).toBeNull();
    expect(
      planPageDrop(pages, "A", { targetId: "A2", placement: "inside" }),
    ).toBeNull();
    expect(
      planPageDrop(pages, "A", { targetId: "A1", placement: "before" }),
    ).toBeNull();
  });
});
