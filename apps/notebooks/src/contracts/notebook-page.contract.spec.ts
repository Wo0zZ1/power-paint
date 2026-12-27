import {
  createNotebookPageSchema,
  notebookPageMutationSchema,
  reorderNotebookPagesSchema,
  updateNotebookPageSchema,
} from "@power-paint/contracts";

const operationId = "00000000-0000-4000-8000-000000000001";
const pageId = "00000000-0000-4000-8000-000000000002";

describe("Notebook page contracts", () => {
  test("Перенос принимает только родителя, пустой PATCH отклоняется", () => {
    const revision = { expectedRevision: 1, operationId };
    expect(
      updateNotebookPageSchema.parse({ ...revision, parentId: null }),
    ).toEqual({ ...revision, parentId: null });
    expect(updateNotebookPageSchema.safeParse(revision).success).toBe(false);
  });
  test("Принимает создание страницы со стабильными идентификаторами", () => {
    const input = { title: "", operationId, clientPageId: pageId };

    expect(createNotebookPageSchema.safeParse(input)).toEqual({
      success: true,
      data: input,
    });
  });

  test.each([
    { label: "отсутствующий operationId", input: { title: "" } },
    {
      label: "не-UUID operationId",
      input: { title: "", operationId: "operation" },
    },
    {
      label: "не-UUID clientPageId",
      input: { title: "", operationId, clientPageId: "page" },
    },
    {
      label: "title длиннее 100 символов",
      input: { title: "a".repeat(101), operationId },
    },
  ])("Отклоняет создание страницы: $label", ({ input }) => {
    expect(createNotebookPageSchema.safeParse(input).success).toBe(false);
  });

  test("Принимает мутацию страницы с положительной целой ревизией", () => {
    const input = { expectedRevision: 1, operationId };

    expect(notebookPageMutationSchema.safeParse(input)).toEqual({
      success: true,
      data: input,
    });
  });

  test.each([
    { label: "отсутствующий operationId", input: { expectedRevision: 1 } },
    { label: "отсутствующую expectedRevision", input: { operationId } },
    {
      label: "нулевую expectedRevision",
      input: { operationId, expectedRevision: 0 },
    },
    {
      label: "отрицательную expectedRevision",
      input: { operationId, expectedRevision: -1 },
    },
    {
      label: "дробную expectedRevision",
      input: { operationId, expectedRevision: 1.5 },
    },
    {
      label: "строковую expectedRevision",
      input: { operationId, expectedRevision: "1" },
    },
  ])("Отклоняет мутацию страницы: $label", ({ input }) => {
    expect(notebookPageMutationSchema.safeParse(input).success).toBe(false);
  });

  test("Принимает порядок страниц с ревизией каждой страницы", () => {
    const input = {
      operationId,
      pages: [{ id: pageId, position: 0, expectedRevision: 1 }],
    };

    expect(reorderNotebookPagesSchema.safeParse(input)).toEqual({
      success: true,
      data: input,
    });
  });

  test.each([
    {
      label: "отсутствующий operationId",
      input: { pages: [{ id: pageId, position: 0, expectedRevision: 1 }] },
    },
    {
      label: "не-UUID страницы",
      input: {
        operationId,
        pages: [{ id: "page", position: 0, expectedRevision: 1 }],
      },
    },
    {
      label: "отсутствующую ревизию страницы",
      input: { operationId, pages: [{ id: pageId, position: 0 }] },
    },
    {
      label: "нулевую ревизию страницы",
      input: {
        operationId,
        pages: [{ id: pageId, position: 0, expectedRevision: 0 }],
      },
    },
  ])("Отклоняет изменение порядка: $label", ({ input }) => {
    expect(reorderNotebookPagesSchema.safeParse(input).success).toBe(false);
  });
});
