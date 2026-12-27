import { diffVersionText } from "./diffText";

describe("diffVersionText", () => {
  test("Показывает добавленные, удалённые и общие строки без raw JSON", () => {
    expect(diffVersionText("same\nnew", "same\nold")).toEqual([
      { type: "unchanged", text: "same" },
      { type: "removed", text: "old" },
      { type: "added", text: "new" },
    ]);
  });
});
