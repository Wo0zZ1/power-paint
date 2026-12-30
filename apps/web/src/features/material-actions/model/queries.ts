import { useQuery } from "@tanstack/react-query";

import { UsersApi } from "@/entities/user/model/api";
import { WorkspacesApi } from "@/entities/workspace/model/api";

import { list } from "../api";

type Panel = Parameters<typeof list>[0];

export const materialsKeys = {
  all: ["materials"] as const,
  scope: (actor: string) => [...materialsKeys.all, actor] as const,
  panel: (actor: string, panel: Panel) =>
    [...materialsKeys.scope(actor), panel] as const,
  destinations: (actor: string) =>
    [...materialsKeys.scope(actor), "destinations"] as const,
  people: (actor: string, term: string) =>
    [...materialsKeys.scope(actor), "people", term] as const,
};

export function useMaterials(actor: string, panel: Panel) {
  return useQuery({
    queryKey: materialsKeys.panel(actor, panel),
    gcTime: 0,
    queryFn: ({ signal }) => list(panel, signal),
  });
}

async function destinations() {
  const areas = [];
  let cursor: string | undefined;
  do {
    const page = await WorkspacesApi.getAll({
      manageable: true,
      limit: 100,
      cursor,
    });
    areas.push(...page.items.map((row) => row.workspace));
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return areas;
}

export function useMaterialChoices(
  actor: string,
  mode: "invite" | "move",
  term: string,
) {
  const areas = useQuery({
    queryKey: materialsKeys.destinations(actor),
    queryFn: destinations,
    enabled: mode === "move",
    gcTime: 0,
  });
  const users = useQuery({
    queryKey: materialsKeys.people(actor, term),
    queryFn: () => UsersApi.getAll({ query: term }),
    enabled: mode === "invite" && Boolean(term),
    gcTime: 0,
  });

  return { areas, users };
}
