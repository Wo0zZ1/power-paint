import {
  ATTACHMENT_MAX_FILE_SIZE_BYTES,
  createAttachmentSchema,
} from "@power-paint/contracts";

const validAttachment = {
  providerFileKey: "file-key",
  name: "report.pdf",
  mimeType: "application/pdf",
  size: 1,
  receipt: "a".repeat(64),
};

describe("Notebook attachment contracts", () => {
  test("Обрезает пробелы в имени файла", () => {
    const result = createAttachmentSchema.safeParse({
      ...validAttachment,
      name: "  report.pdf  ",
    });

    expect(result).toMatchObject({
      success: true,
      data: { name: "report.pdf" },
    });
  });

  test.each([1, ATTACHMENT_MAX_FILE_SIZE_BYTES])(
    "Принимает допустимый размер файла: %s",
    (size) => {
      expect(
        createAttachmentSchema.safeParse({ ...validAttachment, size }).success,
      ).toBe(true);
    },
  );

  test.each([
    { label: "пустое имя", data: { name: "" } },
    { label: "пробельное имя", data: { name: "   " } },
    { label: "имя длиннее 255 символов", data: { name: "a".repeat(256) } },
    { label: "пустой ключ файла", data: { providerFileKey: "" } },
    {
      label: "ключ файла длиннее 500 символов",
      data: { providerFileKey: "a".repeat(501) },
    },
    { label: "пустой MIME-тип", data: { mimeType: "" } },
    { label: "нулевой размер", data: { size: 0 } },
    { label: "отрицательный размер", data: { size: -1 } },
    { label: "дробный размер", data: { size: 1.5 } },
    {
      label: "размер выше лимита",
      data: { size: ATTACHMENT_MAX_FILE_SIZE_BYTES + 1 },
    },
    { label: "receipt короче 64 символов", data: { receipt: "a".repeat(63) } },
    { label: "receipt длиннее 64 символов", data: { receipt: "a".repeat(65) } },
    { label: "receipt в верхнем регистре", data: { receipt: "A".repeat(64) } },
    { label: "receipt с не-hex символами", data: { receipt: "g".repeat(64) } },
  ])("Отклоняет $label", ({ data }) => {
    expect(
      createAttachmentSchema.safeParse({ ...validAttachment, ...data }).success,
    ).toBe(false);
  });
});
