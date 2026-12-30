import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { cookies } from "next/headers";

import { getQueryClient } from "@/shared/api";
import { readFilters } from "@/shared/api/dashboard/resourceQuery";

import {
  sectionOptions,
  visibleSections,
  type View,
} from "@/widgets/dashboard/model/sections";
import { Dashboard } from "@/widgets/dashboard/ui/Dashboard";

export type DashboardSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;
export async function DashboardPage({
  searchParams,
  view,
}: {
  searchParams: DashboardSearchParams;
  view: View;
}) {
  const [raw, session] = await Promise.all([searchParams, cookies()]);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw))
    if (typeof value === "string") params.set(key, value);
  const filters = readFilters(params);
  const client = getQueryClient();
  await Promise.all(
    visibleSections(view, filters.type).map((section) =>
      client.prefetchInfiniteQuery(
        sectionOptions(
          section,
          filters,
          view === "home" ? 9 : 24,
          session.toString(),
        ),
      ),
    ),
  );
  const initialPanel =
    raw.panel === "trash" || raw.panel === "invitations"
      ? raw.panel
      : undefined;
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <Dashboard initial={filters} initialPanel={initialPanel} view={view} />
    </HydrationBoundary>
  );
}
