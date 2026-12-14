/*
 * Spudlog service worker: lets the app open on the rig with no signal.
 *
 *   pages (HTML)        network first; on failure the last copy this device
 *                       saw, else /offline. Only clean 200s are kept, never
 *                       redirects (e.g. to /login) or auth pages.
 *   /_next/static/*     cache first: file names are content hashes, so a
 *                       cached file never goes stale.
 *   everything else     straight to the network (API, RSC payloads, Supabase).
 *
 * Reports themselves never live here: they go to the IndexedDB outbox and
 * are synced by the app (ADR-005). Cached pages hold company data, so the
 * app clears them on sign-out ({type: "clear-pages"}).
 */
const VERSION = "v1";
const PAGES = `pages-${VERSION}`;
const STATIC = `static-${VERSION}`;
const OFFLINE_URL = "/offline";
const MAX_STATIC = 300;
const NEVER_CACHE = [/^\/login/, /^\/auth\//, /^\/onboarding/, /^\/api\//];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.add(OFFLINE_URL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === "navigate" && !NEVER_CACHE.some((re) => re.test(url.pathname))) {
    event.respondWith(page(request));
  }
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "clear-pages") {
    event.waitUntil(
      caches.delete(PAGES).then(() => caches.open(PAGES)).then((c) => c.add(OFFLINE_URL)),
    );
  } else if (data.type === "warm" && Array.isArray(data.urls)) {
    // Save pages the engineer is likely to need offline (e.g. each well's
    // report form) while there is signal. Same-origin paths only.
    const urls = data.urls.filter((u) => typeof u === "string" && u.startsWith("/")).slice(0, 40);
    event.waitUntil(Promise.all(urls.map((u) => store(new Request(u, { credentials: "same-origin" })))));
  }
});

async function page(request) {
  try {
    return await store(request);
  } catch {
    const cache = await caches.open(PAGES);
    return (
      (await cache.match(request, { ignoreSearch: false })) ||
      (await cache.match(request, { ignoreSearch: true })) ||
      (await cache.match(OFFLINE_URL)) ||
      Response.error()
    );
  }
}

/** Fetches a page and keeps a copy if it is a clean, signed-in 200. */
async function store(request) {
  const response = await fetch(request);
  if (response.ok && !response.redirected && response.type === "basic") {
    const cache = await caches.open(PAGES);
    await cache.put(request.url, response.clone());
  }
  return response;
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    trim(cache);
  }
  return response;
}

async function trim(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_STATIC)).map((k) => cache.delete(k)));
}
