// FuelTrack Studio — boot + view orchestration.
import * as store from "./core/store.js";
import { on, emit } from "./core/bus.js";
import { uid, today, sleep, r0, clamp } from "./core/util.js";
import { migrateFromClassic, migrateExtrasFromClassic } from "./core/migrate.js";
import { h, toast, liveGlass } from "./ui/dom.js";
import { createBackdrop } from "./gl/backdrop.js";
import { createLens } from "./gl/lens.js";
import { createThreads } from "./ui/thread.js";
import { createHeader } from "./ui/header.js";
import { createComposer } from "./ui/composer.js";
import { createGrid } from "./ui/grid.js";
import { flock } from "./ui/transition.js";
import { openEditor } from "./ui/editor.js";
import { openSettings } from "./ui/settings.js";
import { openScanner } from "./ui/scanner.js";
import { openDay } from "./ui/today.js";
import { openAddMenu } from "./ui/addmenu.js";
import { openPortion } from "./ui/food.js";
import { openPhoto } from "./ui/photo.js";
import { energy } from "./core/life.js";
import * as agent from "./ai/agent.js";
import { ensureImage } from "./ai/images.js";

async function boot() {
  await store.init();
  const imported = await migrateFromClassic().catch(() => 0);
  await migrateExtrasFromClassic().catch(() => 0);

  const app = document.getElementById("app");
  const backdrop = createBackdrop(document.getElementById("backdrop"));
  const lens = createLens(document.getElementById("lens"));
  liveGlass();

  const threadLayer = h("div", { id: "threadLayer", style: { position: "absolute", inset: "0", transformOrigin: "50% 45%" } });
  const gridLayer = h("div", { id: "gridLayer", style: { position: "absolute", inset: "0", visibility: "hidden", transformOrigin: "50% 40%" } });
  app.append(gridLayer, threadLayer);

  let view = "thread";
  let fl = null; // active flock

  // ---------- thread ⇄ grid ----------
  function beginToGrid(origin) {
    header.closePanel();
    grid.prepare(threads.date);
    gridLayer.style.visibility = "";
    const pairs = threads.visibleTiles().map((a) => ({ a, b: grid.tileFor(a.closest(".fcard").dataset.entry) })).filter((p) => p.b);
    const cascade = grid.visibleTiles().filter((t) => !pairs.some((p) => p.b === t));
    return flock({ pairs, threadLayer, gridLayer, cascade, origin });
  }
  async function toGrid(origin, velocity = 0) {
    if (view !== "thread") return;
    view = "grid";
    fl = fl || beginToGrid(origin);
    lens.pulse(origin?.x, origin?.y); backdrop.ripple(origin?.x ?? innerWidth / 2, origin?.y ?? innerHeight / 2);
    await fl.finish(1, velocity); fl = null;
  }
  function beginToThread(entryId, date, origin) {
    if (date && date !== threads.date) threads.setDate(date);
    threadLayer.style.visibility = "";
    if (entryId) threads.scrollToEntry(entryId);
    const pairs = threads.visibleTiles().map((a) => ({ a, b: grid.tileFor(a.closest(".fcard").dataset.entry) })).filter((p) => p.b);
    const cascade = grid.visibleTiles().filter((t) => !pairs.some((p) => p.b === t));
    const f = flock({ pairs, threadLayer, gridLayer, cascade, origin });
    f.set(1);
    return f;
  }
  async function toThread(entryId, date, origin, velocity = 0) {
    if (view !== "grid") return;
    view = "thread";
    fl = fl || beginToThread(entryId, date, origin);
    lens.pulse(origin?.x, origin?.y); backdrop.ripple(origin?.x ?? innerWidth / 2, origin?.y ?? innerHeight / 2);
    await fl.finish(0, velocity); fl = null;
    grid.hide();
  }
  // pinch: scrub the flock with your fingers, release to commit
  let pinch0 = null;
  const threadPinch = {
    pinchStart: (c) => { if (view !== "thread" || fl) return; pinch0 = c; fl = beginToGrid(c); },
    pinchMove: ({ scale }) => { if (fl && view === "thread") fl.set(clamp((1 - scale) / 0.45, 0, 1.15)); },
    pinchEnd: () => { if (!fl || view !== "thread") return; if (fl.progress > 0.3) toGrid(pinch0, 2); else fl.finish(0).then(() => { fl = null; grid.hide(); }); },
  };
  const gridPinch = {
    pinchStart: (c) => { if (view !== "grid" || fl) return; pinch0 = c; fl = beginToThread(null, threads.date, c); },
    pinchMove: ({ scale }) => { if (fl && view === "grid") fl.set(1 - clamp((scale - 1) / 0.6, 0, 1.1)); },
    pinchEnd: () => { if (!fl || view !== "grid") return; if (fl.progress < 0.7) toThread(null, null, pinch0, -2); else fl.finish(1).then(() => (fl = null)); },
  };

  // ---------- views ----------
  const threads = createThreads(threadLayer, {
    onDateChange: (d, dir) => { header.setDate(d, dir); warm(); },
    onOpenEntry: (id, t) => openEditor(id, t),
    onSuggest: (text, d) => send({ text }, d),
    pinch: threadPinch,
  });
  const header = createHeader(threadLayer, {
    onGrid: () => toGrid({ x: 34, y: 40 }),
    onGauge: () => openDay(threads.date, { onSettings: openSettings, onOpenEntry: (id) => focusEntry(id) }),
    onToday: () => { if (threads.date !== today()) threads.setDate(today(), 1); },
  });
  const composer = createComposer(threadLayer, {
    onSend: (payload) => send(payload, threads.date),
    onStop: () => agent.stop(threads.date),
    onPlus: () => openAddMenu(threads.date, { onScan: scan, onPhoto: () => composer.pickPhoto() }),
  });
  const grid = createGrid(gridLayer, {
    onOpen: (id, date, t) => { const r = t.getBoundingClientRect(); toThread(id, date, { x: r.left + r.width / 2, y: r.top + r.height / 2 }); },
    onBack: () => toThread(null, null, { x: 34, y: 40 }),
    onSettings: () => openSettings(),
    pinch: gridPinch,
  });
  header.setDate(threads.date);

  // ---------- companion ----------
  function send(payload, date) {
    if (!payload.text && !payload.imageData) return;
    agent.send(date, payload);
  }
  on("agent:state", ({ date, busy }) => { if (date === threads.date) composer.setBusy(busy); });

  function scan() { const d = threads.date; openScanner({ onProduct: (food) => openPortion(food, { date: d }) }); }
  function focusEntry(id) {
    const c = threads.scrollToEntry(id); if (!c) return;
    c.classList.remove("flash"); void c.offsetWidth; c.classList.add("flash");
  }
  // tap a photo you sent → full view + save to Photos
  threadLayer.addEventListener("click", (e) => { const img = e.target.closest(".msg.user .photo"); if (!img) return;
    const m = store.messages(threads.date).find((x) => x.id === img.closest(".msg").dataset.id); openPhoto(m?.imageData || img.src, m?.text || "meal"); });

  // ---------- ambience ----------
  function warm() { const en = energy(threads.date); backdrop.setWarmth(en.food / Math.max(1, en.budget)); }
  on("entries", warm); warm();

  if (imported) toast(`Brought over ${imported} meals from FuelTrack classic ✨`, 3200);
  try { const t = sessionStorage.getItem("ftToast"); if (t) { sessionStorage.removeItem("ftToast"); toast(t, 3200); } } catch {}
  document.documentElement.classList.add("ready");

  // repair any dishes without images (e.g. after import), a few at a time
  setTimeout(async () => {
    const seen = new Set();
    for (const e of store.allEntries().slice(-60).reverse()) {
      if (seen.has(e.dish)) continue; seen.add(e.dish);
      if (!(await store.getImage(e.dish))) await ensureImage(e.dish, e.name);
    }
  }, 1500);

  // dev/test hooks
  // Opened from Plate with a question ("Ask Fuel about …") → put it in the composer.
  const qs = new URLSearchParams(location.search);
  const ask = qs.get("ask");
  if (ask) setTimeout(() => composer.fill(ask), 400);
  // Opened from Plate's menu: go straight to that sheet.
  const openers = {
    settings: () => openSettings(), scan: () => scan(), today: () => openDay(threads.date, { onSettings: openSettings }),
    water: () => import("./ui/body.js").then((m) => m.openWater(threads.date)),
    exercise: () => import("./ui/body.js").then((m) => m.openExercise(threads.date)),
    weight: () => import("./ui/body.js").then((m) => m.openWeight()),
    goals: () => import("./ui/body.js").then((m) => m.openGoals()),
    progress: () => import("./ui/progress.js").then((m) => m.openProgress()),
  };
  if (openers[qs.get("open")]) setTimeout(openers[qs.get("open")], 450);
  if (qs.get("open") === "photo") setTimeout(() => toast("Tap the camera to photograph your meal"), 600);
  window.__ft = { store, agent, threads, grid, toGrid, toThread, emit, openEditor, openSettings, openDay, openAddMenu };
}

if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !location.search.includes("nosw")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
boot().catch((e) => { console.error(e); document.body.append(Object.assign(document.createElement("pre"), { textContent: "Couldn't start: " + e.message, style: "padding:40px;white-space:pre-wrap" })); });
