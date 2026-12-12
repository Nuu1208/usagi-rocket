"use strict";

const scope = self.registration.scope;
const cachePrefix = `rabbit-rocket:${scope}:`;
// Bump the version when any precached file changes.
const cacheName = `${cachePrefix}v2`;
const files = [
  "./", "style.css", "game.js", "manifest.webmanifest",
  "assets/moon-flight.webp", "assets/rabbit-rocket.webp", "assets/cloud-landing.webp", "assets/rounded-japanese.woff2",
  "assets/app-icon-180.png", "assets/app-icon-192.png", "assets/app-icon-512.png",
];
const appUrls = new Set(files.map((path) => new URL(path, scope).href));

self.addEventListener("install", (event) => {
  const requests = Array.from(appUrls, (url) => new Request(url, { cache: "reload" }));
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const oldCaches = names.filter((name) => name.startsWith(cachePrefix) && name !== cacheName);
    await Promise.all(oldCaches.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate") {
    url.search = "";
    if (url.href === new URL("index.html", scope).href) url.href = scope;
  }
  if (!appUrls.has(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(url.href)) || fetch(request);
  })());
});
