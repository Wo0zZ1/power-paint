import { CONFIG } from "./config";
import { closePostgresStorage } from "./extensions/database";
import { startCopyChecks } from "./extensions/copy-check";
import { startPageChangeDispatcher } from "./extensions/page-change-dispatcher";
import { hocuspocus } from "./hocuspocus";
import {
  startInvalidationListener,
  stopInvalidationListener,
} from "./invalidation";

let isShuttingDown = false;
let stopDispatcher: (() => void) | undefined;
let stopCopyChecks: (() => void) | undefined;

async function shutdown(signal: NodeJS.Signals) {
  if (isShuttingDown) return;

  isShuttingDown = true;
  stopDispatcher?.();
  stopCopyChecks?.();
  console.log(`[shutdown] signal: ${signal}`);

  await Promise.allSettled([
    hocuspocus.destroy(),
    stopInvalidationListener(),
  ]);
  await closePostgresStorage();

  process.exit(0);
}

async function main() {
  startInvalidationListener();
  await hocuspocus.listen(CONFIG.PORT);
  stopDispatcher = startPageChangeDispatcher();
  stopCopyChecks = startCopyChecks();

  console.log(`[listen] port: ${CONFIG.PORT}`);
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

void main().catch(async (error) => {
  console.error("[startup] failed to start server", error);

  await Promise.allSettled([
    hocuspocus.destroy(),
    stopInvalidationListener(),
    closePostgresStorage(),
  ]);

  process.exit(1);
});
