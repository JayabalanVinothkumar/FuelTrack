// FuelTrack Studio — boot + view orchestration.
import * as store from "./core/store.js";
import { on, emit } from "./core/bus.js";
import { uid, today, sleep, r0, clamp } from "./core/util.js";
import { migrateFromClassic } from "./core/migrate.js";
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
import * as agent from "./ai/agent.js";
import { makeEntry, dayPayload } from "./ai/tools.js";
import { ensureImage } from "./ai/images.js";

async function boot() {
  await store.init();
  const imported = await migrateFromClassic().catch(() => 0);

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
    onSettings: () => openSettings(),
    onToday: () => { if (threads.date !== today()) threads.setDate(today(), 1); },
  });
  const composer = createComposer(threadLayer, {
    onSend: (payload) => send(payload, threads.date),
    onStop: () => agent.stop(threads.date),
    onScan: () => openScanner({ onProduct: (food) => logScanned(food, threads.date) }),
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

  async function logScanned(food, date) {
    store.addMessage({ id: "m" + uid(), date, role: "user", text: "📦 " + food.name, ts: Date.now() });
    const msg = store.addMessage({ id: "m" + uid(), date, role: "assistant", text: "", entryIds: [], ts: Date.now() + 1, streaming: true });
    const e = store.addEntry(makeEntry({ name: food.name, food_id: food.id, amount: food.servingG, unit: food.unit }, { date, msgId: msg.id, source: "barcode" }));
    store.updateMessage(msg.id, { entryIds: [e.id] }, false);
    ensureImage(e.dish, e.name);
    const left = dayPayload(date).kcal_left;
    const reply = `Scanned and logged one ${food.serving.toLowerCase()} — ${r0(e.kcal)} kcal, from the label. ${left >= 0 ? `${left.toLocaleString()} kcal left today.` : `${Math.abs(left).toLocaleString()} over today.`} Tap the card if you had a different amount.`;
    for (const w of reply.match(/\S+\s*/g)) { msg.text += w; emit("stream", { id: msg.id, delta: w }); await sleep(30); }
    store.updateMessage(msg.id, { streaming: false }, true);
  }

  // ---------- ambience ----------
  function warm() { const t = store.totals(threads.date), g = store.goals(); backdrop.setWarmth(t.kcal / g.kcal); }
  on("entries", warm); warm();

  if (imported) toast(`Brought over ${imported} meals from FuelTrack classic ✨`, 3200);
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
  window.__ft = { store, agent, threads, grid, toGrid, toThread, emit, openEditor, openSettings };
}

if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !location.search.includes("nosw")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
boot().catch((e) => { console.error(e); document.body.append(Object.assign(document.createElement("pre"), { textContent: "Couldn't start: " + e.message, style: "padding:40px;white-space:pre-wrap" })); });
