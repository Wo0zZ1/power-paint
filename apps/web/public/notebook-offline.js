const CACHE_NAME = "power-paint-notebook-shell-v1";
const NOTEBOOK_PATH = /^\/notebooks\/[\da-f-]{36}\/?$/i;

function staticAsset(url) {
  return (
    url.origin === self.location.origin &&
    url.pathname.startsWith("/_next/static/")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  const path = event.data?.path;
  if (
    event.data?.kind !== "prepare-notebook" ||
    typeof path !== "string" ||
    !NOTEBOOK_PATH.test(path)
  )
    return;

  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const shell = await fetch(path, {
        credentials: "omit",
        cache: "no-store",
      });
      if (
        !shell.ok ||
        !shell.headers.get("content-type")?.includes("text/html")
      )
        return;
      await cache.put(path, shell);
      const assets = Array.isArray(event.data.assets) ? event.data.assets : [];
      await Promise.allSettled(
        assets.map(async (asset) => {
          const url = new URL(asset);
          if (staticAsset(url) && !(await cache.match(url.href)))
            await cache.add(new Request(url.href, { credentials: "omit" }));
        }),
      );
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && NOTEBOOK_PATH.test(url.pathname)) {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(url.pathname)) ?? Response.error();
      }),
    );
  } else if (staticAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(
          new Request(request, { credentials: "omit" }),
        );
        if (response.ok) await cache.put(request, response.clone());
        return response;
      })(),
    );
  }
});
