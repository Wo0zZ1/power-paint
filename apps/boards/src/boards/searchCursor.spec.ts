import { decodeSearchCursor, encodeSearchCursor } from "@power-paint/contracts";

describe("Search cursor contract", () => {
  test("Сохраняет дату, кириллицу и id при roundtrip", () => {
    const updated = {
      sort: "updated" as const,
      value: "2026-12-29T10:00:00.000Z",
      id: "board-1",
    };
    const named = { sort: "name" as const, value: "Альфа", id: "board-2" };

    expect(encodeSearchCursor(updated)).toBe(
      Buffer.from(JSON.stringify(updated)).toString("base64url"),
    );
    expect(encodeSearchCursor(named)).toBe(
      Buffer.from(JSON.stringify(named)).toString("base64url"),
    );
    expect(decodeSearchCursor(encodeSearchCursor(updated), "updated")).toEqual(
      updated,
    );
    expect(decodeSearchCursor(encodeSearchCursor(named), "name")).toEqual(
      named,
    );
  });

  test.each([
    "",
    "%%%",
    "not-a-cursor",
    Buffer.from([0xff]).toString("base64url"),
    Buffer.from(
      JSON.stringify({ sort: "updated", value: "bad", id: "x" }),
    ).toString("base64url"),
  ])("Отклоняет повреждённый cursor %j", (cursor) => {
    expect(decodeSearchCursor(cursor, "updated")).toBeUndefined();
  });

  test("Отклоняет валидный cursor другой сортировки", () => {
    const cursor = encodeSearchCursor({
      sort: "name",
      value: "Альфа",
      id: "x",
    });
    expect(decodeSearchCursor(cursor, "updated")).toBeUndefined();
  });
});
