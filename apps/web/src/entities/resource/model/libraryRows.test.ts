/** @jest-environment node */
import { libraryRows } from "./library";

const rows = [
  { kind: "board", resourceId: "board", pinned: true, openedAt: null },
  {
    kind: "notebook",
    resourceId: "notebook",
    pinned: false,
    openedAt: "2026-12-27T12:00:00.000Z",
  },
];

describe("libraryRows", () => {
  let request: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    request = jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Unexpected fetch"));
  });

  afterEach(() => jest.restoreAllMocks());

  test.each(["favorites", "history"] as const)(
    "Загружает раздел %s без кеширования и с исходным AbortSignal",
    async (list) => {
      request.mockResolvedValue(
        new Response(JSON.stringify(rows), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
      const controller = new AbortController();

      await expect(libraryRows(list, controller.signal)).resolves.toEqual(rows);
      expect(request).toHaveBeenCalledWith(`/api/users/me/library/${list}`, {
        cache: "no-store",
        signal: controller.signal,
      });
    },
  );

  test("Передаёт сетевую ошибку вызывающему коду", async () => {
    request.mockRejectedValueOnce(new Error("Offline"));
    await expect(
      libraryRows("favorites", new AbortController().signal),
    ).rejects.toThrow("Offline");
  });

  test("Не подменяет временную ошибку загрузки пустым списком", async () => {
    request.mockResolvedValue(new Response(null, { status: 503 }));

    await expect(
      libraryRows("history", new AbortController().signal),
    ).rejects.toThrow("Cannot load personal library");
  });
});
