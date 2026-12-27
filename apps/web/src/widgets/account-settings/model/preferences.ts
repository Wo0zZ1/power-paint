export type Preferences = { mentions: boolean; replies: boolean };
export async function preferences(
  data?: Preferences,
  send = fetch,
  signal?: AbortSignal,
): Promise<Preferences> {
  const response = await send("/api/notebook-pages/notifications/preferences", {
    cache: "no-store",
    signal,
    ...(data && {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  });
  if (!response.ok) throw new Error("Cannot access notification settings");
  return data ?? response.json();
}
