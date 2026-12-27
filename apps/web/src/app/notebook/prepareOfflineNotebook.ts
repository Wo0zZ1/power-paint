export async function prepareOfflineNotebook() {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.register(
    "/notebook-offline.js",
    {
      scope: "/notebooks/",
    },
  );
  // После перехода с главной ready всё ещё относится к исходному документу.
  const worker =
    registration.active ?? registration.waiting ?? registration.installing;
  if (!worker) return;
  await new Promise<void>((resolve) => {
    const onStateChange = () => {
      if (worker.state !== "activated" && worker.state !== "redundant") return;
      worker.removeEventListener("statechange", onStateChange);
      resolve();
    };
    worker.addEventListener("statechange", onStateChange);
    onStateChange();
  });
  if (worker.state !== "activated") return;

  worker.postMessage({
    kind: "prepare-notebook",
    path: window.location.pathname,
    assets: performance.getEntriesByType("resource").map(({ name }) => name),
  });
}
