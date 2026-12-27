export async function notifyComment(
  pageId: string,
  threadId: string,
  messageId: string,
  send = globalThis.fetch,
) {
  if (!send) return;
  for (const delay of [0, 300, 1200, 3000]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      const response = await send(
        "/api/notebook-pages/" + pageId + "/notifications",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threadId, messageId }),
          keepalive: true,
        },
      );
      if (response.ok) return;
      if (response.status !== 409 && response.status < 500) break;
    } catch {
      continue;
    }
  }
  console.warn("Comment notification delivery failed");
}
