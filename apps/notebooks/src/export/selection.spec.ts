import { ExportService } from "./export.service";
jest.mock("../config", () => ({ CONFIG: {} }));
const getState = jest.fn().mockResolvedValue(new Uint8Array([0, 0]));
const pages = {
  list: async () => [
    { id: "a", title: "A" },
    { id: "b", title: "B" },
    { id: "c", title: "C", parentId: "a" },
  ],
};
const service = new ExportService(
  pages as never,
  { getOne: async () => ({ notebook: { name: "Book" } }) } as never,
  { getState } as never,
  {} as never,
  { render: jest.fn() } as never,
);
beforeEach(() => {
  getState.mockClear();
});
test("Экспортирует в порядке дерева без невыбранных страниц", async () => {
  await service.notebook("book", "viewer", ["b", "c"]);
  expect(getState.mock.calls).toEqual([["c"], ["b"]]);
});
test.each([
  { ids: [], status: 400 },
  { ids: ["a", "a"], status: 400 },
  { ids: ["a", "foreign"], status: 404 },
])("Отклоняет $ids до чтения содержимого", async ({ ids, status }) => {
  await expect(service.notebook("book", "viewer", ids)).rejects.toMatchObject({
    status,
  });
  expect(getState).not.toHaveBeenCalled();
});
