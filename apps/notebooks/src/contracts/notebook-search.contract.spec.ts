import { notebooksSearchQuerySchema } from "@power-paint/contracts";

describe("Notebook search contracts", () => {
  test("Применяет сортировку и лимит по умолчанию", () => {
    expect(notebooksSearchQuerySchema.safeParse({})).toEqual({
      success: true,
      data: { sort: "updated", limit: 24 },
    });
  });

  test("Нормализует полный запрос и сохраняет фильтры", () => {
    const input = {
      q: "  Физика  ",
      workspaceId: "00000000-0000-4000-8000-000000000001",
      access: "shared",
      sort: "name",
      limit: "100",
      cursor: "cursor_fixture",
    };

    expect(notebooksSearchQuerySchema.safeParse(input)).toEqual({
      success: true,
      data: { ...input, q: "Физика", limit: 100 },
    });
  });

  test.each([
    { label: "пробел", q: " " },
    { label: "табуляция и перенос строки", q: "\t\n" },
  ])("Убирает пустой поисковый запрос: $label", ({ q }) => {
    const result = notebooksSearchQuerySchema.safeParse({ q });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.q).toBeUndefined();
  });

  test("Принимает минимальный лимит и нормализует его в число", () => {
    expect(notebooksSearchQuerySchema.safeParse({ limit: "1" })).toEqual({
      success: true,
      data: { sort: "updated", limit: 1 },
    });
  });

  test.each([
    { label: "нулевой", limit: "0" },
    { label: "больше максимума", limit: "101" },
    { label: "дробный", limit: "1.5" },
    { label: "нечисловой", limit: "abc" },
  ])("Отклоняет $label лимит", ({ limit }) => {
    expect(notebooksSearchQuerySchema.safeParse({ limit }).success).toBe(false);
  });

  test.each([
    { label: "q с NUL", input: { q: "ab\0cd" } },
    { label: "числовой q", input: { q: 42 } },
    { label: "невалидный workspaceId", input: { workspaceId: "bad-id" } },
    { label: "неизвестный access", input: { access: "editor" } },
    { label: "неизвестный sort", input: { sort: "created" } },
    { label: "числовой cursor", input: { cursor: 42 } },
  ])("Отклоняет запрос: $label", ({ input }) => {
    expect(notebooksSearchQuerySchema.safeParse(input).success).toBe(false);
  });

  test.each(["owned", "public"])(
    "Принимает фильтр доступа %s",
    (access) => {
      expect(notebooksSearchQuerySchema.safeParse({ access })).toEqual({
        success: true,
        data: { access, sort: "updated", limit: 24 },
      });
    },
  );
});
