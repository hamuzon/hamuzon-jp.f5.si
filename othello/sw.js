const CACHE_PREFIX = "othello-";
const CACHE_NAME = `${CACHE_PREFIX}app-v1`;
const FONT_CACHE = `${CACHE_PREFIX}fonts-v1`;

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

function isCacheable(response) {
  return !!response && response.ok && response.type !== "opaque";
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.map((key) => {
          if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME && key !== FONT_CACHE) {
            return caches.delete(key);
          }
          return null;
        })
      );
      await self.clients.claim();
    })()
  );
});

async function handleNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      cache.put(request, response.clone()).catch(() => {});
      cache.put(scopeUrl("index.html"), response.clone()).catch(() => {});
      cache.put(scopeUrl("./"), response.clone()).catch(() => {});
    }
    return response;
  } catch (_) {
    const cached =
      (await cache.match(scopeUrl("index.html"))) ||
      (await cache.match(scopeUrl("./")));
    if (cached) return cached;
    return new Response("オフラインのため表示できません。 / Offline", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (_) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    return new Response("", { status: 504, statusText: "Offline" });
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === "opaque")) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (_) {
    return new Response("", { status: 504, statusText: "Offline" });
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (request.headers.has("range")) return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    if (
      url.hostname === "fonts.googleapis.com" ||
      url.hostname === "fonts.gstatic.com"
    ) {
      event.respondWith(cacheFirst(request, FONT_CACHE));
    }
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }

  if (url.pathname === new URL(scopeUrl("sw.js")).pathname) return;

  if (/\.(?:png|ico|svg|webmanifest)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request, CACHE_NAME));
    return;
  }

  if (/\.(?:html|css|js|json)$/.test(url.pathname)) {
    event.respondWith(networkFirst(request));
  }
});
