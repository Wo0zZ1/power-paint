import type { WorkspaceWithAccess } from "@power-paint/contracts";
import { infiniteQueryOptions } from "@tanstack/react-query";

import { fetchInitWithCookies, GET_BASE_API_URL } from "@/shared/api";
import type { ResourceFilters } from "@/shared/api/dashboard/resourceQuery";
import { DASHBOARD_QUERY_KEY } from "@/shared/constants/queryKeys";

import {
  fetchResourcePage,
  resourcePageParams,
} from "@/entities/resource/model/resourcePage";
import type { RecentResource } from "@/entities/resource/model/types";

export type Section = "recent" | "boards" | "notebooks" | "workspaces";
export type View = Section | "home";
export type SectionItem =
  RecentResource | { kind: "workspace"; value: WorkspaceWithAccess };

export function visibleSections(
  view: View,
  type: ResourceFilters["type"],
): Section[] {
  if (view !== "home") return [view];
  if (type) return ["recent", type === "board" ? "boards" : "notebooks"];
  return ["recent", "workspaces", "boards", "notebooks"];
}

export function sectionOptions(
  section: Section,
  filters: ResourceFilters,
  limit: number,
  cookieString?: string,
) {
  const sectionFilters = {
    ...filters,
    type:
      section === "notebooks"
        ? "notebook"
        : section === "boards"
          ? "board"
          : filters.type,
  };
  const params = resourcePageParams(sectionFilters, limit);
  if (section === "workspaces") params.delete("type");

  return infiniteQueryOptions({
    queryKey: [DASHBOARD_QUERY_KEY, section, params.toString()],
    staleTime: 30000,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({
      pageParam,
      signal,
    }): Promise<{ items: SectionItem[]; nextCursor: string | null }> => {
      if (section !== "workspaces")
        return fetchResourcePage({
          params,
          cursor: pageParam,
          signal,
          cookieString,
        });

      const query = new URLSearchParams(params);
      if (pageParam) query.set("cursor", pageParam);
      const response = await fetch(
        GET_BASE_API_URL() + "/workspaces?" + query,
        { ...fetchInitWithCookies({ cookieString }), signal },
      );
      if (!response.ok) throw new Error("Failed to fetch dashboard section");
      const page: {
        items: WorkspaceWithAccess[];
        nextCursor: string | null;
      } = await response.json();
      return {
        ...page,
        items: page.items.map((value) => ({
          kind: "workspace" as const,
          value,
        })),
      };
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}
