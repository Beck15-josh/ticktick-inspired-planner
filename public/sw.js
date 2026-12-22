/* Tempo service worker: offline app shell with a network-first navigation. */
const CACHE_NAME = "tempo-shell-v13";
const PRECACHE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
];

async function offlineShell() {
  const cache = await caches.open(CACHE_NAME);
  const indexUrl = new URL("./index.html", self.location.href).href;
  const rootUrl = new URL("./", self.location.href).href;
  const cached =
    (await cache.match(indexUrl, { ignoreVary: true })) ||
    (await cache.match(rootUrl, { ignoreVary: true }));
  if (!cached) {
    return new Response("Tempo is offline and its app shell is not cached yet.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  // Return a fresh response so no old encoding or server-only headers follow
  // the cached HTML into an offline navigation.
  return new Response(await cached.text(), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function precacheShell() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(
    PRECACHE.map(async (path) => {
      try {
        await cache.add(path);
      } catch {
        // Keep the install alive if one secondary icon is unavailable.
      }
    }),
  );

  // Cache the hashed JS/CSS referenced by the shell. They are normally fetched
  // before the worker controls the page, which would leave the first visit
  // unable to load offline until a second visit.
  try {
    const response = await fetch("./index.html", { cache: "reload" });
    if (!response.ok) return;
    await cache.put("./index.html", response.clone());
    const html = await response.text();
    const assets = new Set(
      [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((match) => match[1]),
    );
    await Promise.all(
      [...assets].map(async (path) => {
        try {
          await cache.add(new URL(path, self.location.href).href);
        } catch {
          // The runtime cache will fill any asset that could not be reached now.
        }
      }),
    );
  } catch {
    // Offline installs still keep the icons and shell that were cached above.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (!response.ok) return offlineShell();
          const copy = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put("./index.html", copy))
            .catch(() => undefined);
          return response;
        } catch {
          return offlineShell();
        }
      })(),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached || Response.error());
    }),
  );
});
