import { validateParent } from "./page-tree";
const pages = [
  { id: "one", parentId: null, deletedAt: null },
  { id: "two", parentId: "one", deletedAt: null },
  { id: "three", parentId: "two", deletedAt: null },
  { id: "deleted", parentId: null, deletedAt: new Date() },
];
it.each(["one", "three", "foreign", "deleted"])(
  "запрещает недопустимого родителя %s",
  (parent) => {
    expect(() => validateParent(pages, "one", parent)).toThrow();
  },
);
it("разрешает перенос на верхний уровень и между ветками", () => {
  expect(() => validateParent(pages, "two", null)).not.toThrow();
  expect(() => validateParent(pages, "three", "one")).not.toThrow();
});
