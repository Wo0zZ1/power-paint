import type {
  BoardsSearchQuery,
  BoardsSearchResponse,
  NotebooksSearchResponse,
} from "@power-paint/contracts";
import { z } from "zod";

import {
  filterParams,
  type ResourceKind,
} from "@/shared/api/dashboard/resourceQuery";
import { fetchInitWithCookies } from "@/shared/api/fetchInitWithCookies";

import { resourceData, type RecentResource, type ResourcePage } from "./types";

type Query = BoardsSearchQuery & { type?: ResourceKind };
const cursorSchema = z.object({
  filters: z.string(),
  board: z.union([z.null(), z.literal(false), z.string().min(1)]),
  notebook: z.union([z.null(), z.literal(false), z.string().min(1)]),
});
type Cursor = z.infer<typeof cursorSchema>;
const nameOrderSchema = z.array(z.number().int().nonnegative());
export class InvalidResourceCursor extends Error {
  constructor() {
    super("Invalid cursor");
  }
}

async function sortByDatabaseName(
  candidates: RecentResource[],
  fetcher: (url: string, init: RequestInit) => Promise<Response>,
) {
  const url = new URL(
    "/internal/boards/name-order",
    process.env.BOARDS_SERVICE_URL ?? "http://localhost:3004",
  );
  const response = await fetcher(url.href, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      entries: candidates.map((item) => {
        const { id, name } = resourceData(item);
        return { id, name };
      }),
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Failed to compare resource names");
  const order = nameOrderSchema.parse(await response.json());
  if (
    order.length !== candidates.length ||
    new Set(order).size !== candidates.length ||
    order.some((index) => index >= candidates.length)
  )
    throw new Error("Invalid resource name order");
  return order.map((index) => candidates[index]);
}
function readCursor(raw: string | undefined, filters: string): Cursor {
  if (raw === undefined) return { filters, board: null, notebook: null };
  try {
    const bytes = Buffer.from(raw, "base64url");
    if (bytes.toString("base64url") !== raw) throw new Error();
    const cursor = cursorSchema.parse(JSON.parse(bytes.toString()));
    if (cursor.filters !== filters) throw new Error();
    return cursor;
  } catch {
    throw new InvalidResourceCursor();
  }
}

export async function searchResources(
  query: Query,
  cookieString: string,
  fetcher: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<ResourcePage> {
  const filters = filterParams(query);
  if (query.profileId) filters.set("profileId", query.profileId);
  const cursor = readCursor(query.cursor, filters.toString());
  async function load(kind: ResourceKind) {
    if (cursor[kind] === false || (query.type && kind !== query.type))
      return { items: [] as RecentResource[], nextCursor: null };
    const params = new URLSearchParams(filters);
    params.delete("type");
    params.set("limit", String(query.limit));
    const boundary = cursor[kind];
    if (boundary) params.set("cursor", boundary);
    const response = await fetcher(
      process.env.GATEWAY_URL + "/api/" + kind + "s/search?" + params,
      fetchInitWithCookies({ cookieString }),
    );
    if (!response.ok) {
      if (response.status === 400 && boundary)
        throw new InvalidResourceCursor();
      throw new Error("Failed to search " + kind + "s");
    }
    if (kind === "board") {
      const page: BoardsSearchResponse = await response.json();
      return {
        ...page,
        items: page.items.map((value) => ({ kind, value }) as RecentResource),
      };
    }
    const page: NotebooksSearchResponse = await response.json();
    return {
      ...page,
      items: page.items.map((value) => ({ kind, value }) as RecentResource),
    };
  }
  const [boards, notebooks] = await Promise.all([
    load("board"),
    load("notebook"),
  ]);
  const pages = { board: boards, notebook: notebooks };
  const indices = { board: 0, notebook: 0 };
  const items: RecentResource[] = [];
  const compare = (a: RecentResource, b: RecentResource) => {
    const left = resourceData(a),
      right = resourceData(b);
    return (
      Number(new Date(right.updatedAt)) - Number(new Date(left.updatedAt)) ||
      right.id.localeCompare(left.id)
    );
  };
  if (query.sort === "name") {
    const candidates = [...boards.items, ...notebooks.items];
    const ordered =
      boards.items.length && notebooks.items.length
        ? await sortByDatabaseName(candidates, fetcher)
        : candidates;
    for (const item of ordered.slice(0, query.limit)) {
      indices[item.kind]++;
      items.push(item);
    }
  }
  while (query.sort === "updated" && items.length < query.limit) {
    const board = boards.items[indices.board],
      notebook = notebooks.items[indices.notebook];
    if (!board && !notebook) break;
    const next =
      board && (!notebook || compare(board, notebook) <= 0) ? board : notebook;
    items.push(next);
    indices[next.kind]++;
  }
  for (const kind of ["board", "notebook"] as const) {
    const page = pages[kind];
    if (indices[kind] === page.items.length && !page.nextCursor) {
      cursor[kind] = false;
      continue;
    }
    if (!indices[kind]) continue;
    const last = resourceData(page.items[indices[kind] - 1]);
    cursor[kind] = Buffer.from(
      JSON.stringify({
        sort: query.sort,
        value:
          query.sort === "name"
            ? last.name
            : new Date(last.updatedAt).toISOString(),
        id: last.id,
      }),
    ).toString("base64url");
  }
  return {
    items,
    nextCursor:
      cursor.board === false && cursor.notebook === false
        ? null
        : Buffer.from(JSON.stringify(cursor)).toString("base64url"),
  };
}
