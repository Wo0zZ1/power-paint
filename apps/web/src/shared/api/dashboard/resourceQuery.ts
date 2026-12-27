import type { BoardsSearchQuery } from "@power-paint/contracts";
export type ResourceKind = "board" | "notebook";
export type ResourceFilters = Partial<Pick<BoardsSearchQuery,"q"|"access"|"workspaceId"|"sort">> & {type?: ResourceKind};
export function filterParams(filters: ResourceFilters) {
  const params = new URLSearchParams();
  for(const key of ["q","type","workspaceId","access","sort"] as const) {
    const value = filters[key];
    if(value && !(key==="sort" && value==="updated")) params.set(key,value);
  }
  return params;
}
export function readFilters(params: URLSearchParams): ResourceFilters {
  const access=params.get("access"), type=params.get("type");
  return {q:params.get("q")?.trim() || undefined, type:type==="board"||type==="notebook"?type:undefined, workspaceId:params.get("workspaceId")||undefined, access:access==="owned"||access==="public"||access==="shared"?access:undefined, sort:params.get("sort")==="name"?"name":"updated"};
}
