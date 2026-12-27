import { fetchInitWithCookies, GET_BASE_API_URL } from "@/shared/api";
import {
  filterParams,
  type ResourceFilters,
} from "@/shared/api/dashboard/resourceQuery";

import type { ResourcePage } from "./types";

export function resourcePageParams(filters: ResourceFilters, limit: number) {
  const params = filterParams(filters);
  params.set("limit", String(limit));
  return params;
}

export async function fetchResourcePage({
  params,
  cursor,
  signal,
  cookieString,
  send = fetch,
}: {
  params: URLSearchParams;
  cursor?: string;
  signal?: AbortSignal;
  cookieString?: string;
  send?: typeof fetch;
}): Promise<ResourcePage> {
  const query = new URLSearchParams(params);
  if (cursor) query.set("cursor", cursor);

  const response = await send(
    GET_BASE_API_URL() + "/dashboard/resources?" + query,
    {
      ...fetchInitWithCookies({ cookieString }),
      signal,
    },
  );
  if (!response.ok) throw new Error("Failed to fetch resource page");

  return response.json();
}
