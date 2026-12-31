// Offline cache for FuelTrack Studio. Bump VERSION on every release.
const VERSION = "fuel-studio-3.7.0";
const SHELL = [
  "./", "./index.html", "./manifest.webmanifest",
  "./styles/tokens.css", "./styles/base.css", "./styles/glass.css", "./styles/thread.css", "./styles/grid.css", "./styles/sheet.css", "./styles/panels.css",
  "./src/main.js",
  "./src/core/store.js", "./src/core/bus.js", "./src/core/util.js", "./src/core/spring.js", "./src/core/gestures.js", "./src/core/migrate.js", "./src/core/keys.js", "./src/core/life.js", "./src/core/shrink.js", "./src/core/barcode.js",
  "./src/data/foods.js",
  "./src/ai/providers.js", "./src/ai/tools.js", "./src/ai/agent.js", "./src/ai/local.js", "./src/ai/images.js", "./src/ai/matte.js",
  "./src/gl/gl.js", "./src/gl/backdrop.js", "./src/gl/fx.js", "./src/gl/lens.js",
  "./src/ui/dom.js", "./src/ui/tile.js", "./src/ui/cards.js", "./src/ui/thread.js", "./src/ui/header.js", "./src/ui/composer.js",
  "./src/ui/grid.js", "./src/ui/transition.js", "./src/ui/sheet.js", "./src/ui/editor.js", "./src/ui/settings.js", "./src/ui/scanner.js",
  "./src/ui/log.js", "./src/ui/charts.js", "./src/ui/food.js", "./src/ui/meals.js", "./src/ui/body.js", "./src/ui/progress.js", "./src/ui/today.js", "./src/ui/addmenu.js", "./src/ui/photo.js",
  "./vendor/zxing.min.js", "./assets/icon-180.png", "./assets/icon-192.png", "./assets/icon-512.png",
];

self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k.startsWith("fuel-studio-")).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;     // APIs go straight to the network
  if (url.pathname.includes("/classic/")) return;                                // the classic app has its own worker
  if (e.request.mode === "navigate") {                                           // network-first for the page, so updates land
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(VERSION).then((cc) => cc.put("./index.html", c)); return r; })
      .catch(() => caches.open(VERSION).then((c) => c.match("./index.html"))));
    return;
  }
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request).then((r) => {
    if (r.ok) { const c = r.clone(); caches.open(VERSION).then((cc) => cc.put(e.request, c)); }
    return r;
  })));
});
