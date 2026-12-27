import type { ResourceKind } from "@/shared/api/dashboard/resourceQuery";

export type Material = { kind: ResourceKind; id: string };
type Entry = Material & {
  name: string;
  incoming?: boolean;
  contact?: string;
  trash?: { deletedAt: string };
};
export type Operation = Material &
  (
    | { type: "move"; workspaceId: string }
    | { type: "invite"; recipientId: string }
    | { type: "accept" | "dismiss" | "restore" }
  );
export async function list(
  panel: "invitations" | "trash",
  signal: AbortSignal,
  send = fetch,
) {
  const groups = await Promise.all(
    (["board", "notebook"] as const).map(async (kind) => {
      const result = await send("/api/" + kind + "s/" + panel, {
        signal,
        cache: "no-store",
      });
      if (!result.ok) throw new Error("Cannot load materials");
      const entries: Entry[] = await result.json();
      return entries.map((row) => ({ ...row, kind }));
    }),
  );
  return groups.flat();
}

export async function action(input: Operation, send = fetch) {
  const { kind, id, type } = input;
  const base = "/api/" + kind + "s/";
  const path =
    type === "dismiss"
      ? "invitations/" + id
      : type === "accept"
        ? "invitations/" + id + "/accept"
        : id + "/" + (type === "invite" ? "invitations" : type);
  const body =
    input.type === "move"
      ? { workspaceId: input.workspaceId }
      : input.type === "invite"
        ? { recipientId: input.recipientId }
        : undefined;
  const result = await send(base + path, {
    method: type === "dismiss" ? "DELETE" : "POST",
    ...(body && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (!result.ok) throw new Error("Material action failed");
}
