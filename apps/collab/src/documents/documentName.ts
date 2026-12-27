import { z } from "zod";

export type ParsedDocumentName =
  | { kind: "board"; id: string }
  | { kind: "notebook-page"; id: string };

const NOTEBOOK_PAGE_PREFIX = "notebook-page:";

export const parseDocumentName = (name: string): ParsedDocumentName | null => {
  if (z.guid().safeParse(name).success) return { kind: "board", id: name };

  if (!name.startsWith(NOTEBOOK_PAGE_PREFIX)) return null;
  const id = name.slice(NOTEBOOK_PAGE_PREFIX.length);

  return z.guid().safeParse(id).success ? { kind: "notebook-page", id } : null;
};
