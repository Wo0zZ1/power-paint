import type { Hocuspocus } from "@hocuspocus/server";
import { EVENT_STREAMS } from "@power-paint/contracts";
import { createPublisher } from "@power-paint/events";

import { CONFIG } from "./config";

let publisher: ReturnType<typeof createPublisher> | undefined;

export function closeNotebookPages(
  instance: Pick<Hocuspocus, "documents">,
  pageIds: string[],
) {
  for (const id of pageIds) {
    const room = instance.documents.get("notebook-page:" + id);
    room?.connections.forEach(({ connection }) =>
      connection.webSocket.close(4403, "Notebook access changed"),
    );
  }
}

export function publishNotebookPagesInvalidation(pageIds: string[]) {
  publisher ??= createPublisher(CONFIG.REDIS_URL);
  publisher.publish(EVENT_STREAMS.NOTEBOOK_PAGE_ACCESS_CHANGED, { pageIds });
}

export async function closeNotebookPagesPublisher() {
  const current = publisher;
  publisher = undefined;
  await current?.close();
}
