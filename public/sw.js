const SHELL_CACHE = "splitr-shell-v4"
const ASSET_CACHE = "splitr-assets-v4"

const PRECACHE_URLS = [
  "/offline",
  "/logo.svg",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
]

self.addEventListener("install", event => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then(cache => cache.addAll(PRECACHE_URLS.map(url => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener("activate", event => {
  const validCaches = new Set([SHELL_CACHE, ASSET_CACHE])
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys.filter(key => key.startsWith("splitr-") && !validCaches.has(key)).map(key => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

function isStaticAssetRequest(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/logo.svg" ||
    url.pathname === "/manifest.webmanifest" ||
    /\.(?:svg|png|jpg|jpeg|webp|ico|woff2|css|js)$/i.test(url.pathname)
  )
}

self.addEventListener("fetch", event => {
  const { request } = event
  if (request.method !== "GET") return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Never intercept auth/session endpoints, RSC flight updates, or Next dev HMR streams
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.includes("webpack-hmr") ||
    url.pathname.includes("hot-update") ||
    request.headers.has("Next-Action") ||
    request.headers.get("RSC") === "1" ||
    url.searchParams.has("_rsc")
  ) {
    return
  }

  // Navigation requests: network-first so auth state stays fresh; fall back to /offline only when offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const offlinePage = await caches.match("/offline", { cacheName: SHELL_CACHE })
        if (offlinePage) return offlinePage
        return new Response("Offline — please check your connection and retry.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        })
      }),
    )
    return
  }

  // Static assets: stale-while-revalidate while online; cache-only when offline to avoid red console spam
  if (isStaticAssetRequest(url)) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async cache => {
        const cached = await cache.match(request)
        if (cached && self.navigator && self.navigator.onLine === false) {
          return cached
        }

        const networkPromise = fetch(request)
          .then(response => {
            if (response && response.ok && response.type === "basic") {
              void cache.put(request, response.clone())
            }
            return response
          })
          .catch(() => null)

        return cached || (await networkPromise) || Response.error()
      }),
    )
  }
})

self.addEventListener("sync", event => {
  if (event.tag === "sync-offline-expenses") {
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clients => {
        for (const client of clients) {
          client.postMessage({ type: "SPLITR_SYNC_EXPENSES" })
        }
      }),
    )
  }
})

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    void self.skipWaiting()
  }
})
