import { z } from "zod";

const idSchema = z.uuid();

export function parseResourceLink(href: string) {
  const match = /^\/(boards|notebooks)\/([^/?#]+)(?:\?page=([^&#]+))?$/.exec(href);
  if (!match || match[0] !== href) return null;
  const [, kind, id, pageId] = match;
  if (!idSchema.safeParse(id).success) return null;
  if (kind === "boards")
    return pageId ? null : { href, id, key: "board" as const };
  if (pageId && !idSchema.safeParse(pageId).success) return null;
  return { href, id, pageId, key: pageId ? "page" as const : "notebook" as const };
}
