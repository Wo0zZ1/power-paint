import { pageTree } from "./pageTree";
test("родители идут перед потомками, потерявшие родителя страницы остаются видимы", () => {
  const items = [
    { id: "b", parentId: "a" },
    { id: "c", parentId: "b" },
    { id: "d", parentId: "gone" },
    { id: "a" },
  ];
  const tree = pageTree(items);
  expect(tree.map(({ page, depth }) => [page.id, depth])).toEqual([
    ["d", 0],
    ["a", 0],
    ["b", 1],
    ["c", 2],
  ]);
  expect(pageTree(items, "b").map(({ page }) => page.id)).toEqual(["d", "a"]);
});
test("при цикле в локальном кеше каждая страница показывается один раз", () => {
  expect(
    pageTree([
      { id: "a", parentId: "b" },
      { id: "b", parentId: "a" },
    ]),
  ).toHaveLength(2);
});
