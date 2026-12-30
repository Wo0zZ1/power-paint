import { useInfiniteQuery } from "@tanstack/react-query";

import type { ResourceFilters } from "@/shared/api/dashboard/resourceQuery";

import { sectionOptions, type Section } from "./sections";

export function useResourceSection(
  section: Section,
  filters: ResourceFilters,
  limit: number,
) {
  return useInfiniteQuery(sectionOptions(section, filters, limit));
}
