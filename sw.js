// Offline cache for FuelTrack (Plate). Bump VERSION on every release.
// Studio (/studio/) and the classic app (/classic/) have their own workers.
const VERSION = "plate-2.0.0";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./plate.html", "./next.html", "./next/app.css", "./next/app.js", "./next/tiffin.js", "./next/motion.js", "./next/sound.js", "./next/progress.js", "./next/activity.js", "./next/setup.js", "./next/home.js", "./next/scan.js", "./next/see.js", "./next/meal.js", "./next/streak.js", "./next/font/urbanist.woff2",
  "./plate/plate.css",
  "./plate/leaf.svg",
  "./plate/app.js",
  "./plate/foods.js",
  "./plate/roll.js",
  "./plate/demo.js",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./studio/src/core/store.js",
  "./studio/src/core/bus.js",
  "./studio/src/core/util.js", "./studio/src/core/life.js",
  "./studio/src/core/migrate.js",
  "./studio/src/core/shrink.js", "./studio/src/core/barcode.js", "./studio/vendor/zxing.min.js",
  "./studio/src/data/foods.js",
  "./studio/src/ai/agent.js", "./studio/src/ai/providers.js", "./studio/src/ai/tools.js",
  "./studio/src/ai/local.js", "./studio/src/ai/images.js", "./studio/src/ai/matte.js",
  "./food/banana.webp",
  "./food/chapati.webp",
  "./food/chicken-65.webp",
  "./food/chicken-biryani.webp",
  "./food/coconut-chutney.webp",
  "./food/curd-rice.webp",
  "./food/dal.webp",
  "./food/filter-coffee.webp",
  "./food/green-salad.webp",
  "./food/idli.webp",
  "./food/masala-dosa.webp",
  "./food/medu-vada.webp",
  "./food/milk-tea.webp",
  "./food/prawn-thokku.webp",
  "./food/rasam.webp",
  "./food/sambar-rice.webp",
  "./food/sambar.webp",
  "./food/upma.webp",
  "./food/uttapam.webp",
];

self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
// remove old caches: earlier Plate versions and the Studio caches that used to live at the root
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && (k.startsWith("plate-") || k.startsWith("studio-"))).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const base = new URL("./", self.registration.scope).pathname;
  const rel = url.pathname.slice(base.length);
  if (rel.startsWith("classic/") || (rel.startsWith("studio/") && !rel.startsWith("studio/src/") && !rel.startsWith("studio/vendor/"))) return;
  if (e.request.mode === "navigate") {
    const page = rel === "plate.html" || rel === "next.html" ? "./" + rel : "./index.html"; // each page keeps its own offline copy
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(VERSION).then((cc) => cc.put(page, c)); return r; })
      .catch(() => caches.open(VERSION).then((c) => c.match(page))));
    return;
  }
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request).then((r) => {
    if (r.ok) { const c = r.clone(); caches.open(VERSION).then((cc) => cc.put(e.request, c)); }
    return r;
  })));
});
