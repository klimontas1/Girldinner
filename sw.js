/*
  girl dinner — offline helper ("service worker")
  ------------------------------------------------------
  Saves a copy of the app on the phone so it still works with no
  internet connection.

  How it stays up to date:
  - App files (the page, styles, recipes, scripts) are fetched fresh
    from the internet first, and the saved copy is only used offline.
    So a change shows up on the next load, with no double-refresh.
  - When saving files, it skips the browser's short-term cache
    (cache: "reload"), so it never re-saves an old version.
  - Fonts and other extras are saved and reused (they never change).

  After changing any app file, bump CACHE_NAME (v9 -> v10) to clear
  old saved copies.
*/
const CACHE_NAME = "whatsfordinner-v9";
const APP_FILES = [
  "./",
  "index.html",
  "style.css",
  "recipes.js",
  "app.js",
  "manifest.json",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png"
];

// First visit (or new version): save fresh copies of the app files.
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      cache.addAll(APP_FILES.map(url => new Request(url, { cache: "reload" })))
    )
  );
  self.skipWaiting();
});

// New version: throw away old saved copies.
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const sameSite = new URL(request.url).origin === self.location.origin;

  if (sameSite) {
    // App files: internet first (fresh), saved copy when offline.
    event.respondWith(
      fetch(request, { cache: "no-cache" }).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(() =>
        caches.match(request, { ignoreSearch: true }).then(saved =>
          saved || (request.mode === "navigate" ? caches.match("index.html") : undefined)
        )
      )
    );
    return;
  }

  // Fonts and other extras: saved copy first, otherwise go online and save it.
  event.respondWith(
    caches.match(request).then(saved => {
      if (saved) return saved;
      return fetch(request).then(response => {
        if (response.ok || response.type === "opaque") {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
