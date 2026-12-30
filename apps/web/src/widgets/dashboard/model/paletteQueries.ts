import { useQuery } from "@tanstack/react-query";

import {
  fetchResourcePage,
  resourcePageParams,
} from "@/entities/resource/model/resourcePage";

const paletteKeys = {
  all: ["palette"] as const,
  search: (actor: string, query: string, limit: number) =>
    [...paletteKeys.all, actor, query, limit] as const,
};
export function usePaletteResources(actor: string, query: string) {
  const limit = 6;
  return useQuery({
    queryKey: paletteKeys.search(actor, query, limit),
    enabled: Boolean(query),
    gcTime: 0,
    queryFn: ({ signal }) =>
      fetchResourcePage({
        params: resourcePageParams({ q: query }, limit),
        signal,
      }),
  });
}
