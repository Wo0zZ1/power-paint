import type { BoardWithAccess, NotebooksSearchResponse } from "@power-paint/contracts";
export type RecentResource = {kind:"board";value:BoardWithAccess} | {kind:"notebook";value:NotebooksSearchResponse["items"][number]};
export interface ResourcePage { items:RecentResource[];nextCursor:string|null }
export function resourceData(resource:RecentResource) {
  return resource.kind==="board"?resource.value.board:resource.value.notebook;
}
