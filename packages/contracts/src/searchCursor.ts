import { z } from "zod";

const cursorTextSchema = z.string().refine((value) => !value.includes("\0"));
const cursorIdSchema = cursorTextSchema.min(1);
const searchCursorSchema = z.discriminatedUnion("sort", [
  z.object({
    sort: z.literal("updated"),
    value: z.iso.datetime({ precision: 3 }),
    id: cursorIdSchema,
  }),
  z.object({
    sort: z.literal("name"),
    value: cursorTextSchema,
    id: cursorIdSchema,
  }),
]);

export type SearchCursor = z.infer<typeof searchCursorSchema>;
export type SearchSort = SearchCursor["sort"];

const encodeBase64Url = (bytes: Uint8Array) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};

const decodeBase64Url = (cursor: string) => {
  if (!/^[\w-]*$/.test(cursor)) return undefined;
  try {
    const binary = atob(cursor.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return encodeBase64Url(bytes) === cursor ? bytes : undefined;
  } catch {
    return undefined;
  }
};

export const encodeSearchCursor = (cursor: SearchCursor) =>
  encodeBase64Url(new TextEncoder().encode(JSON.stringify(cursor)));

export const decodeSearchCursor = (
  cursor: string,
  sort: SearchSort,
): SearchCursor | undefined => {
  const bytes = decodeBase64Url(cursor);
  if (!bytes) return undefined;

  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return undefined;
  }

  const result = searchCursorSchema.safeParse(data);
  return result.success && result.data.sort === sort ? result.data : undefined;
};
