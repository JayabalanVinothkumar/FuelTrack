// Plate — FuelTrack's main screen. One question: how much can I still eat today?
// Every position comes from the Plate spec's 402 × 874 design and is scaled to the phone's width.
// The diary is FuelTrack's own store, so Studio (/studio/) sees the same food and vice versa.
import * as store from "../studio/src/core/store.js";
import { on } from "../studio/src/core/bus.js";
import { uid, iso, addDays, mealFor, r1 } from "../studio/src/core/util.js";
import { dishKey } from "../studio/src/data/foods.js";
import { migrateFromClassic, migrateExtrasFromClassic } from "../studio/src/core/migrate.js";
import { ALL, plateFood, artFor, groupKey, displayName, DEFAULT_QUICK } from "./foods.js";
import { Roll } from "./roll.js";
import * as life from "../studio/src/core/life.js";
import { shrink } from "../studio/src/core/shrink.js";
import * as agent from "../studio/src/ai/agent.js";
import { chain, status, clearCooldowns } from "../studio/src/ai/providers.js";
import { seedDemo } from "./demo.js";
import { ensureImage, generatorReady } from "../studio/src/ai/images.js";

// ---------- clock (launch setting ?now=2026-12-22T09:41 for testing) ----------
const Q = new URLSearchParams(location.search);
const NOW0 = Q.get("now") ? new Date(Q.get("now")) : null, T0 = Date.now();
const now = () => (NOW0 ? new Date(NOW0.getTime() + Date.now() - T0) : new Date());
const todayIso = () => iso(now());
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DUR = RM ? 150 : 480, EASE = "cubic-bezier(.3,.8,.25,1)";

// ---------- tiny DOM helper ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
const $ = (s, r = document) => r.querySelector(s);
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const ICON = {
  search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="m9.5 6 6 6-6 6"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path d="M12 3.5c3.1 3.9 5.8 7.1 5.8 10.3a5.8 5.8 0 0 1-11.6 0C6.2 10.6 8.9 7.4 12 3.5z"/></svg>',
  run: '<svg viewBox="0 0 24 24"><circle cx="14.5" cy="4.6" r="1.9"/><path d="M8.5 20.5l2.6-5.2 3 2.2V21M7 11.2l3-3.4 3.4.6 2 3 2.9 1.2M11.1 15.3l1.6-4.6"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.7l1.2-1.6c.3-.4.8-.6 1.3-.6h2.6c.5 0 1 .2 1.3.6L15.8 6h1.7A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.4" r="3.4"/></svg>',
  clear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" class="fill"/><path d="M9 9l6 6M15 9l-6 6" class="x"/></svg>',
};

// ---------- state ----------
const S = {
  date: null, week: false,
  sheet: null,              // null (day) | "add" | "edit" | "list" | "search" | "water" | "exercise" | "photo" | "menu"
  draft: null,              // { food, qty, time, entryId, origin, per, portion }
  undo: null, undoTimer: 0,
  photo: null,              // { state: "setup" | "working" | "done" | "failed", shot, date, ids, msgs, note }
};
let U = 1, H = 874;
const appTop = () => app.getBoundingClientRect().top; // design y 0 on screen (the status bar may be above it)
const appLeft = () => app.getBoundingClientRect().left; // on a wide screen the app is a centred phone-width column
const X = (v) => v * U;

// ---------- water & exercise (stored by Studio's life.js, so both apps agree) ----------
const ACTS = [["Walking", "Walking (moderate)"], ["Brisk walk", "Walking (brisk)"], ["Running", "Running (8 km/h)"], ["Cycling", "Cycling (moderate)"],
  ["Gym", "Strength training"], ["Yoga", "Yoga"], ["Cricket", "Cricket (batting/bowling)"], ["Badminton", "Badminton"], ["Football", "Football / Soccer"],
  ["Swimming", "Swimming (moderate)"], ["HIIT", "HIIT"], ["Dancing", "Dancing"], ["Housework", "Housework"]]
  .map(([label, name]) => ({ label, name, met: life.EXERCISES.find((e) => e[0] === name)[1] }));
const waterGoal = () => store.goals().water || 8;
const OPEN = new Set(["add", "edit", "list", "water", "exercise", "photo"]);

// ---------- data ----------
const lines = (d) => store.entries(d).slice().sort((a, b) => a.ts - b.ts);
const goals = () => store.goals();
const quick = () => {
  const q = store.kv.get("plateQuick", DEFAULT_QUICK).filter((id) => plateFood(id));
  return q.length >= 5 ? q.slice(0, 5) : [...q, ...DEFAULT_QUICK.filter((id) => !q.includes(id))].slice(0, 5);
};
const hhmm = (ts) => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const timeLabel = (ts) => new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const qtyOf = (e) => e.qty || 1;
const perOf = (e) => { const q = qtyOf(e); return { kcal: e.kcal / q, p: e.p / q, c: e.c / q, f: e.f / q }; };
function portionText(d, q) { return `${d.portion(q)}, ${fmt(d.per.kcal * q)} kcal`; }

function dayTotals(date) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 }, pv = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const e of lines(date)) {
    if (S.draft?.entryId === e.id) continue;
    t.kcal += e.kcal; t.p += e.p; t.c += e.c; t.f += e.f;
  }
  if (S.draft && (S.sheet === "add" || S.sheet === "edit")) {
    const { per, qty } = S.draft;
    for (const k of ["kcal", "p", "c", "f"]) pv[k] = per[k] * qty;
  }
  const burn = life.burned(date) + (S.sheet === "exercise" && S.draft ? S.draft.kcal : 0);
  return { t, pv, burn, sum: { kcal: t.kcal + pv.kcal, p: t.p + pv.p, c: t.c + pv.c, f: t.f + pv.f } };
}
/** foods on the plate: one picture per food, in logging order, with a count */
function plateGroups(date) {
  const m = new Map();
  for (const e of lines(date)) {
    const k = groupKey(e);
    if (!m.has(k)) m.set(k, { key: k, entries: [], art: artFor(e), name: displayName(e), dish: e.dish });
    m.get(k).entries.push(e);
  }
  for (const g of m.values()) g.count = g.entries.reduce((a, e) => a + qtyOf(e), 0);
  return [...m.values()];
}

// ---------- geometry (spec numbers) ----------
function sheetTop(kind) {
  if (S.week) return H + 20;
  if (kind === "search" || kind === "menu") return X(62);
  if (kind) return H - X(874 - 446);
  return H - X(874 - 690);
}
function cardHeight() {
  if (S.week) return X(weekBase() + 32);
  if (OPEN.has(S.sheet)) return Math.min(X(312), sheetTop(S.sheet) - X(118));
  return sheetTop(null) - X(16) - X(118);
}
function plateGeom() {
  if (S.week) { const w = weekGeom().find((d) => d.date === todayIso()); return { cx: X(w.x), cy: X(w.y), R: X(19), s: 19 / 150 }; }
  if (OPEN.has(S.sheet)) return openRoom() < 300 ? { cx: X(326), cy: X(170), R: X(48), s: 48 / 150 } : { cx: X(262), cy: X(274), R: X(110), s: 110 / 150 };
  const d = dayGeom();
  return { cx: X(201), cy: X(d.cy), R: X(d.R), s: d.R / 150 };
}
/** design points between the card's top and an open sheet; below 300 the short layout applies */
const openRoom = () => (sheetTop("add") - X(118)) / U;
/** where the week's stems stand: higher on short screens, so the averages below them stay visible */
const weekBase = () => Math.min(690, H / U - 184);
/** the day view: on short screens (iPhone SE, a Safari tab) the plate shrinks so protein, carbs and fat stay visible */
function dayGeom() {
  const h = (sheetTop(null) - X(16) - X(118)) / U; // day card height in design points
  const macroY = Math.min(488, h - 58);
  const R = Math.max(70, Math.min(150, (macroY - 14 - 114) / 2 / 1.04));
  return { macroY, R, cy: macroY === 488 ? 408 : 118 + 114 + R * 1.04 };
}
/** picture size + offset from centre, as parts of the outer radius */
function placements(n) {
  const at = (size, dist, deg) => ({ size, x: dist * Math.cos((deg * Math.PI) / 180), y: dist * Math.sin((deg * Math.PI) / 180) });
  if (n === 1) return [at(0.8, 0, 0)];
  if (n === 2) return [{ size: 0.58, x: -0.27, y: 0 }, { size: 0.58, x: 0.27, y: 0 }];
  if (n === 3) return [0, 1, 2].map((i) => at(0.54, 0.32, -90 + i * 120));
  if (n === 4) return [0, 1, 2, 3].map((i) => at(0.48, 0.34, -135 + i * 90));
  if (n === 5) return [0, 1, 2, 3, 4].map((i) => at(0.42, 0.375, -90 + i * 72));
  const k = n - 1, chord = 2 * 0.45 * Math.sin(Math.PI / k);
  const size = Math.min(0.4, chord * 0.94, 0.45 * 0.94);
  return [{ size, x: 0, y: 0 }, ...Array.from({ length: k }, (_, i) => at(size, 0.45, -90 + (i * 360) / k))];
}
function weekDays() { return Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i - 6)); }
function weekGeom() {
  const g = goals().kcal || 2000, base = weekBase();
  return weekDays().map((d, i) => {
    const k = store.totals(d).kcal;
    return { date: d, x: 60 + i * 47, y: Math.max(226, base - ((base - 270) * k) / g), kcal: k };
  });
}

// ---------- build the DOM once ----------
const app = $("#app");
const title = h("div", { class: "title t27", role: "heading", "aria-level": "1" });
const sw = h("div", { class: "switch", role: "tablist" },
  h("i", { class: "thumb" }),
  h("button", { class: "t15", role: "tab", "aria-label": "Day", onclick: () => setWeek(false) }, "Day"),
  h("button", { class: "t15", role: "tab", "aria-label": "Week", onclick: () => setWeek(true) }, "Week"));
const menuBtn = h("button", { class: "menubtn", "aria-label": "More: AI chat, photo, barcode, water, exercise, weight, progress, goals, settings", html: ICON.more, onclick: () => openMenu() });
const card = h("div", { class: "card" });
const bigEl = h("div", { class: "big t46" }), big = new Roll(bigEl);
const sub = h("div", { class: "sub t15" });
const goalNote = h("div", { class: "goalnote t13" });
const pill = h("button", { class: "pill t15", onclick: () => openList() }, h("span", { class: "pc" }), h("span", { class: "ico", html: ICON.chev }));
const MAC = [["Protein", "p", "var(--protein)"], ["Carbs", "c", "var(--carbs)"], ["Fat", "f", "var(--fat)"]].map(([name, k, col], i) => {
  const v = h("span", { class: "t20 mv" });
  const el = h("div", { class: `macro m${i + 1}` },
    h("div", { class: "l1" }, v, h("span", { class: "t15 grey mg" })),
    h("div", { class: "l2 t13 grey" }, h("i", { class: "dot", style: `background:${col}` }), name));
  return { el, k, roll: new Roll(v), g: el.querySelector(".mg") };
});
// plate
const SVGNS = "http://www.w3.org/2000/svg";
const svg = (tag, a = {}) => { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
const plateBox = h("div", { class: "plate" });
const ringSvg = svg("svg", { viewBox: "-150 -150 300 300", class: "rings" });
// the steel thali: a brushed rim that carries the rings, and the shallow dish inside it
ringSvg.innerHTML = `<defs>
  <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBFCFB"/><stop offset=".45" stop-color="#DFE3E1"/><stop offset=".6" stop-color="#EEF1EF"/><stop offset="1" stop-color="#C9CFCC"/></linearGradient>
  <linearGradient id="steel-in" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D5DAD8"/><stop offset=".5" stop-color="#EEF1F0"/><stop offset="1" stop-color="#FAFBFA"/></linearGradient></defs>`;
ringSvg.append(svg("circle", { r: 155, class: "rim" }));
const RING = [["p", 143.5, "var(--protein)"], ["c", 125.5, "var(--carbs)"], ["f", 107.5, "var(--fat)"]].map(([k, r, col]) => {
  ringSvg.append(svg("circle", { r, class: "track" }));
  const pv = svg("circle", { r, class: "arc pv", style: `stroke:${col}`, pathLength: 100, transform: "rotate(-90)" });
  const arc = svg("circle", { r, class: "arc", style: `stroke:${col}`, pathLength: 100, transform: "rotate(-90)" });
  ringSvg.append(pv, arc);
  return { k, arc, pv };
});
ringSvg.append(svg("circle", { r: 94, class: "dish" }), svg("circle", { r: 82, class: "hair" }));
const foodsLayer = h("div", { class: "foods" });
plateBox.append(ringSvg, foodsLayer);
const weekEl = h("div", { class: "week" });
const waterLine = h("button", { class: "waterline t13 grey", onclick: () => openWater() });
card.append(bigEl, sub, waterLine, goalNote, pill, plateBox, weekEl, ...MAC.map((m) => m.el));

// sheet + panes
const sheet = h("div", { class: "sheet", role: "dialog" });
const grab = h("div", { class: "grabzone" });
const paneDay = h("div", { class: "pane pday" });
const fieldBtn = h("button", { class: "field t17", "aria-label": "Add a food", onclick: () => openSearch() }, h("span", { class: "mag", html: ICON.search }), h("span", { class: "ph" }, "Add a food"));
const undoBtn = h("button", { class: "undo t15", onclick: () => doUndo() }, "Undo");
const quickRow = h("div", { class: "quick" });
const waterBtn = h("button", { class: "round dayb water", "aria-label": "Add water", html: ICON.drop, onclick: () => openWater() });
const exBtn = h("button", { class: "round dayb exer", "aria-label": "Add exercise", html: ICON.run, onclick: () => openExercise() });
// "capture" opens the iPhone camera at once; pictures from the library go through Studio (⋯ → Photo of a meal)
const camIn = h("input", { type: "file", accept: "image/*", capture: "environment", class: "camin", tabindex: "-1", "aria-hidden": "true" });
const camBtn = h("button", { class: "round dayb cam", "aria-label": "Photograph your meal", html: ICON.camera, onclick: () => openCamera() });
paneDay.append(fieldBtn, undoBtn, camBtn, waterBtn, exBtn, quickRow, camIn);

const paneEdit = h("div", { class: "pane pedit" });
const timeIn = h("input", { type: "time", class: "time t17", "aria-label": "Time" });
const closeBtn = () => h("button", { class: "round close", "aria-label": "Close", html: ICON.close, onclick: () => closeSheet() });
const heroSlot = h("div", { class: "hero" });
const nameEl = h("div", { class: "fname t27" });
const detail = h("div", { class: "detail t15 grey" });
const minus = h("button", { class: "round minus", "aria-label": "Less", html: ICON.minus, onclick: () => stepQty(-1) });
const plus = h("button", { class: "round plus", "aria-label": "More", html: ICON.plus, onclick: () => stepQty(1) });
const amtEl = h("div", { class: "amt t27" }), amt = new Roll(amtEl);
const addBtn = h("button", { class: "btn main t17 badd", onclick: () => (S.sheet === "water" ? commitWater() : S.sheet === "exercise" ? commitExercise() : commitAdd()) }, "Add");
const removeBtn = h("button", { class: "btn grey t17 brem", onclick: () => commitRemove() }, "Remove");
const saveBtn = h("button", { class: "btn main t17 bsave", onclick: () => commitSave() }, "Save");
const chips = h("div", { class: "chips" });
paneEdit.append(timeIn, closeBtn(), heroSlot, nameEl, chips, detail, minus, amtEl, plus, addBtn, removeBtn, saveBtn);

const paneList = h("div", { class: "pane plist" });
const listTitle = h("div", { class: "ltitle t20" });
const listRows = h("div", { class: "rows" });
paneList.append(listTitle, closeBtn(), listRows);

const panePhoto = h("div", { class: "pane pphoto" });
const shotEl = h("div", { class: "shot" });
const phTitle = h("div", { class: "phtitle t20", role: "status" });
const phSub = h("div", { class: "phsub t15 grey" });
const phRows = h("div", { class: "rows phrows" });
const phBtns = h("div", { class: "phbtns" });
panePhoto.append(shotEl, phTitle, phSub, phRows, phBtns, closeBtn());

const paneSearch = h("div", { class: "pane psearch" });
const sIn = h("input", { type: "search", class: "sin t17", placeholder: "Add a food", autocomplete: "off", autocorrect: "off", autocapitalize: "off", spellcheck: "false", enterkeyhint: "search", "aria-label": "Search foods" });
const sClear = h("button", { class: "sclear", "aria-label": "Clear", html: ICON.clear, onclick: () => { sIn.value = ""; drawResults(); sIn.focus(); } });
const sCancel = h("button", { class: "cancel t17", onclick: () => closeSheet() }, "Cancel");
const results = h("div", { class: "rows results" });
paneSearch.append(h("div", { class: "sfield" }, h("span", { class: "mag", html: ICON.search }), sIn, sClear), sCancel, results);

const paneMenu = h("div", { class: "pane pmenu" });
const MENU = [
  ["Try the new design", "The tiffin box: Today and Add, with your diary", "next.html"],
  ["Ask Fuel", "Chat with your AI companion: tell it what you ate", "studio/"],
  ["Photo of a meal", "Fuel works out the calories from a picture", "studio/?open=photo"],
  ["Scan a barcode", "Packaged food from Open Food Facts", "studio/?open=scan"],
  ["Water", "Glasses today", "studio/?open=water"],
  ["Exercise", "Calories burned add to your day", "studio/?open=exercise"],
  ["Weight", "Log it and see the trend", "studio/?open=weight"],
  ["Progress", "Charts for 7, 14 and 30 days", "studio/?open=progress"],
  ["Goals", "Calories, protein, carbs, fat and water", "studio/?open=goals"],
  ["Settings", "AI keys, keys file, relay, backup", "studio/?open=settings"],
  ["FuelTrack classic", "The original app", "classic/"],
];
paneMenu.append(h("div", { class: "ltitle t20" }, "More"), closeBtn(),
  h("div", { class: "rows" }, ...MENU.map(([t, d, href]) => h("a", { class: "row", href },
    h("span", { class: "rt menu" }, h("span", { class: "t17 rn" }, t), h("span", { class: "t13 grey" }, d)),
    h("span", { class: "rchev", html: ICON.chev })))));
sheet.append(grab, paneDay, paneEdit, paneList, panePhoto, paneSearch, paneMenu);
const fly = h("div", { class: "flylayer" });
app.append(title, menuBtn, sw, card, sheet, fly);

// ---------- picture helpers ----------
function pic(src, alt = "") { const i = new Image(); i.src = src; i.alt = alt; i.decoding = "async"; i.draggable = false; return i; }
const isPhoto = (rec) => !!(rec && rec.url && rec.source !== "art"); // "art" is Studio's emoji stand-in
const dishPic = (rec, name) => { const i = pic(rec.url, name); i.dataset.dish = rec.key; return i; };
const looked = new Set(), asked = new Set();
/** a food picture element; foods without studio art show a generated FuelTrack image, or their name until there is one */
function foodPic(art, name, dish) {
  if (art) return pic(art, name);
  const rec = dish && store.peekImage(dish);
  if (isPhoto(rec)) return dishPic(rec, name);
  if (dish && !looked.has(dish)) { looked.add(dish); store.getImage(dish).then((r) => showDishPic(dish, r)); }
  return h("span", { class: "nameart t13", "data-dish": dish }, name);
}
/** a dish's picture is there (or was replaced): put it everywhere the dish is on screen */
function showDishPic(dish, rec) {
  if (!isPhoto(rec)) return;
  document.querySelectorAll(`[data-dish="${CSS.escape(dish)}"]`).forEach((el) => el.replaceWith(dishPic(rec, el.alt || el.textContent)));
}
/** make a picture for a logged food that has none, with the image service set up in Studio (once per launch) */
function wantPhoto(dish, name) {
  if (!dish || asked.has(dish) || !generatorReady()) return;
  asked.add(dish);
  ensureImage(dish, name).catch(() => {}); // arrives as an "image" event
}

// ---------- render ----------
function render() {
  // wider than a tablet in portrait: keep the phone layout, sized to the window's height
  U = innerWidth / innerHeight > 0.8 ? Math.min(innerWidth / 402, innerHeight / 815) : innerWidth / 402; document.documentElement.style.setProperty("--u", U + "px"); H = app.clientHeight;
  const date = S.date, isToday = date === todayIso();
  const g = goals();
  const editing = S.sheet === "add" || S.sheet === "edit" || S.sheet === "exercise";
  app.dataset.open = OPEN.has(S.sheet) ? "1" : "0";
  app.dataset.sheet = S.sheet || "none";
  app.dataset.week = S.week ? "1" : "0";
  app.dataset.room = openRoom() >= 300 ? "full" : openRoom() >= 168 ? "short" : "tiny";

  // title + switch
  title.textContent = S.week ? "Last 7 days" : isToday ? "Today" : new Date(date + "T12:00").toLocaleDateString("en-US", { weekday: "long" });
  sw.dataset.on = S.week ? "week" : "day";
  sw.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-selected", String(S.week === (i === 1))));

  // card
  card.style.setProperty("--macro-y", dayGeom().macroY);
  card.style.setProperty("--week-macro-y", weekBase() - 36);
  card.style.height = cardHeight() + "px";

  // numbers
  if (S.week) {
    const six = weekDays().slice(0, 6).filter((d) => store.entries(d).length);
    const avg = (k) => (six.length ? six.reduce((a, d) => a + store.totals(d)[k], 0) / six.length : 0);
    big.set(fmt(avg("kcal")));
    sub.textContent = "kcal a day on average";
    goalNote.textContent = `Goal ${fmt(g.kcal)}`;
    MAC.forEach((m) => { m.roll.set(fmt(avg(m.k))); m.g.textContent = `\u00a0/ ${fmt(g[m.k])} g`; });
  } else {
    const { t, pv, sum, burn } = dayTotals(date);
    const left = g.kcal + burn - sum.kcal;
    big.set(fmt(Math.abs(left)));
    // exercise adds to the day's budget: "kcal left of 2,240" when 140 were burned on a 2,100 goal
    const of = fmt(g.kcal + burn);
    sub.textContent = left >= 0 ? `kcal left of ${of}` : `kcal over ${of}`;
    const w = life.dayInfo(date).water + (S.sheet === "water" && S.draft ? S.draft.qty : 0);
    const open = OPEN.has(S.sheet);
    waterLine.textContent = open ? `${w}/${waterGoal()} glasses`
      : `${w} of ${waterGoal()} glasses of water${burn ? ` · ${fmt(burn)} kcal burned` : ""}`;
    MAC.forEach((m) => { m.roll.set(fmt(sum[m.k])); m.g.textContent = `\u00a0/ ${fmt(g[m.k])} g`; });
    RING.forEach((r) => {
      const base = Math.min(100, (t[r.k] / (g[r.k] || 1)) * 100), add = Math.min(100 - base, (pv[r.k] / (g[r.k] || 1)) * 100);
      r.arc.style.strokeDasharray = `${base} 100`; r.arc.style.opacity = base > 0.2 ? 1 : 0;
      r.pv.style.strokeDasharray = `${add} 100`; r.pv.style.strokeDashoffset = String(-base); r.pv.style.opacity = add > 0.2 ? 0.36 : 0;
    });
  }
  bigEl.classList.toggle("pending", editing);
  const n = lines(date).length;
  pill.querySelector(".pc").textContent = `${n} ${n === 1 ? "food" : "foods"}`;

  // plate
  const pg = plateGeom();
  plateBox.style.width = plateBox.style.height = X(300) + "px";
  plateBox.style.transform = `translate(${pg.cx - X(16) - X(150)}px, ${pg.cy - X(118) - X(150)}px) scale(${pg.s})`;
  plateBox.style.setProperty("--inv", String(1 / pg.s));
  drawFoods(date);

  // week
  drawWeek();

  // sheet
  const top = sheetTop(S.sheet);
  sheet.style.transform = `translateY(${top}px)`;
  sheet.style.height = H - X(8) - Math.min(top, H - X(184)) + "px";
  if (!S.sheet) drawDayPane();
}

function drawFoods(date) {
  const groups = plateGroups(date);
  const pl = placements(groups.length);
  const keep = new Set();
  groups.forEach((g, i) => {
    keep.add(g.key);
    if (!g.art) wantPhoto(g.dish, g.name);
    let el = foodsLayer.querySelector(`[data-k="${CSS.escape(g.key)}"]`);
    if (!el) {
      el = h("button", { class: "pf", "data-k": g.key, onclick: () => openEdit(g.entries[g.entries.length - 1].id, el) }, foodPic(g.art, g.name, g.dish), h("span", { class: "count t13" }));
      el.style.opacity = "0";
      foodsLayer.append(el);
      requestAnimationFrame(() => { if (!el.dataset.hold) el.style.opacity = ""; });
    }
    const p = pl[i], size = p.size * 150;
    Object.assign(el.style, { width: X(size) + "px", height: X(size) + "px", left: X(150 + p.x * 150 - size / 2) + "px", top: X(150 + p.y * 150 - size / 2) + "px" });
    el.setAttribute("aria-label", `${g.name}${g.count > 1 ? ", " + g.count : ""}`);
    const c = el.querySelector(".count"); c.textContent = g.count; c.style.display = g.count > 1 ? "" : "none";
    el.classList.toggle("lifted", S.sheet === "edit" && g.entries.some((e) => e.id === S.draft?.entryId));
  });
  foodsLayer.querySelectorAll(".pf").forEach((el) => { if (!keep.has(el.dataset.k) && !el.dataset.leaving) { el.dataset.leaving = 1; el.style.opacity = "0"; el.style.transform = "scale(.6)"; setTimeout(() => el.remove(), DUR); } });
}
function slotRect(date, key) {
  const groups = plateGroups(date), i = groups.findIndex((g) => g.key === key);
  if (i < 0) return null;
  const p = placements(groups.length)[i], g = dayGeom(), pg = { cx: X(201), cy: X(g.cy), R: X(g.R) };
  const size = p.size * pg.R;
  return { x: appLeft() + pg.cx + p.x * pg.R - size / 2, y: appTop() + pg.cy + p.y * pg.R - size / 2, w: size, h: size };
}

function drawWeek() {
  const w = weekGeom(), g = goals(), base = weekBase();
  if (!weekEl.firstChild) {
    weekEl.append(svg("svg", { class: "wsvg" }));
  }
  const s = weekEl.firstChild;
  s.setAttribute("viewBox", `16 118 370 722`);
  s.replaceChildren(svg("line", { x1: 36, x2: 366, y1: 270, y2: 270, class: "goalline" }));
  weekEl.querySelectorAll(".wday").forEach((x) => x.remove());
  w.forEach((d, i) => {
    const gp = svg("g", { class: "wcol", style: `--i:${i}` });
    gp.append(svg("rect", { x: d.x - 2, y: d.y + 25, width: 4, height: Math.max(0, base - d.y - 25), rx: 2, class: "stem" }));
    const tot = store.totals(d.date);
    gp.append(svg("circle", { cx: d.x, cy: d.y, r: 21.5, class: "wdisc" }));
    [["p", 17.3, "var(--protein)"], ["c", 13, "var(--carbs)"], ["f", 8.7, "var(--fat)"]].forEach(([k, r, col]) => {
      gp.append(svg("circle", { cx: d.x, cy: d.y, r, class: "wtrack" }));
      const v = Math.min(100, (tot[k] / (g[k] || 1)) * 100);
      if (v > 0.5) gp.append(svg("circle", { cx: d.x, cy: d.y, r, style: `stroke:${col}`, class: "warc", pathLength: 100, "stroke-dasharray": `${v} 100`, transform: `rotate(-90 ${d.x} ${d.y})` }));
    });
    s.append(gp);
    const lab = h("button", { class: "wday t13" + (d.date === todayIso() ? " today" : ""), style: `left:${X(d.x - 16 - 23.5)}px;top:${X(d.y - 118 - 25)}px;height:${X(base - d.y + 25 + 30)}px;width:${X(47)}px;--i:${i}`,
      "aria-label": new Date(d.date + "T12:00").toLocaleDateString("en-US", { weekday: "long" }) + `, ${fmt(d.kcal)} kcal`,
      onclick: () => openDay(d.date) },
      h("span", { style: `top:${X(base - d.y + 25 + 20 - 9)}px` }, new Date(d.date + "T12:00").toLocaleDateString("en-US", { weekday: "short" })));
    weekEl.append(lab);
  });
}

function drawDayPane() {
  const q = quick();
  const have = new Set([...quickRow.children].map((b) => b.dataset.id));
  if (q.join() !== [...quickRow.children].map((b) => b.dataset.id).join()) {
    // keep existing buttons (so pictures don't flicker), add new ones at the front, drop the last
    const els = q.map((id) => [...quickRow.children].find((b) => b.dataset.id === id) || quickBtn(id));
    els.forEach((b, i) => { b.style.left = X(61 - 8 + i * 70 - 29) + "px"; if (!have.has(b.dataset.id)) { b.style.opacity = 0; b.style.transform = "scale(.6)"; requestAnimationFrame(() => { b.style.opacity = ""; b.style.transform = ""; }); } });
    [...quickRow.children].forEach((b) => { if (!q.includes(b.dataset.id)) { b.style.opacity = 0; b.style.transform = "scale(.6)"; setTimeout(() => b.remove(), 200); } });
    els.forEach((b) => { if (!b.parentNode) quickRow.append(b); });
  }
  app.classList.toggle("has-undo", !!S.undo);
  const ps = S.photo?.state;
  camBtn.classList.toggle("busy", ps === "working");
  camBtn.classList.toggle("alert", ps === "failed");
  camBtn.setAttribute("aria-label", ps === "working" ? "Your photo is being read" : ps === "failed" ? "Your photo couldn't be read" : "Photograph your meal");
}
function quickBtn(id) {
  const f = plateFood(id);
  const b = h("button", { class: "qf", "data-id": id, "aria-label": `Add ${f.name}`, onclick: () => openAdd(f, { from: b, origin: "quick" }) }, foodPic(f.art, f.name, dishKey(f.fullName)));
  return b;
}

// ---------- sheet: add / edit ----------
function fillEditor() {
  const d = S.draft;
  heroSlot.replaceChildren(d.picEl());
  nameEl.textContent = d.name;
  detail.textContent = portionText(d, d.qty);
  amt.set(String(d.qty));
  minus.disabled = d.qty <= 1; plus.disabled = d.qty >= 9;
  timeIn.value = d.time;
}
function draftFromFood(f) {
  return { food: f, name: f.name, per: f.per, qty: 1, portion: (q) => f.portion(q), picEl: () => foodPic(f.art, f.name, dishKey(f.fullName)), art: f.art, dish: dishKey(f.fullName), key: f.id };
}
function openAdd(f, { from, origin }) {
  const fromRect = rectOf(from?.querySelector("img, .nameart") || from);
  S.draft = { ...draftFromFood(f), time: hhmm(now().getTime()), origin, fromEl: from };
  if (origin === "quick") from.classList.add("away");
  S.sheet = "add";
  paneEdit.dataset.kind = "add";
  fillEditor();
  render();
  flyTo(fromRect, heroRect(), heroSlot);
}
function openEdit(id, fromEl) {
  const e = store.entry(id); if (!e) return;
  const pf = e.foodId && plateFood(e.foodId);
  const name = displayName(e);
  const per = perOf(e);
  S.draft = {
    entryId: id, name, per, qty: qtyOf(e), time: hhmm(e.ts), origin: "plate", key: groupKey(e), art: artFor(e), dish: e.dish,
    portion: pf ? (q) => pf.portion(q) : (q) => (e.amount ? `${q === 1 ? "" : q + " × "}${Math.round(e.amount / qtyOf(e))} ${e.unit}` : `${q} serving${q === 1 ? "" : "s"}`),
    picEl: () => foodPic(artFor(e), name, e.dish),
  };
  const fromRect = rectOf(fromEl?.querySelector("img, .nameart") || fromEl);
  S.sheet = "edit";
  paneEdit.dataset.kind = "edit";
  fillEditor();
  render();
  flyTo(fromRect, heroRect(), heroSlot);
}
function stepQty(d) {
  if (S.sheet === "exercise") return stepMinutes(d);
  const q = Math.min(9, Math.max(1, S.draft.qty + d));
  if (q === S.draft.qty) return;
  S.draft.qty = q; tap();
  if (S.sheet === "water") drawWaterDetail(); else detail.textContent = portionText(S.draft, q);
  amt.set(String(q));
  minus.disabled = q <= 1; plus.disabled = q >= 9;
  render();
}
// ---------- water & exercise sheets ----------
const iconPic = (svgHtml, cls) => h("span", { class: "iconart " + cls, html: svgHtml });
function openWater() {
  tap();
  const w = life.dayInfo(S.date).water;
  S.draft = { kind: "water", name: "Water", qty: 1, per: { kcal: 0, p: 0, c: 0, f: 0 },
    portion: (q) => `${q} ${q === 1 ? "glass" : "glasses"}, ${q * life.GLASS_ML} ml`, picEl: () => iconPic(ICON.drop, "blue"), time: hhmm(now().getTime()) };
  S.sheet = "water"; paneEdit.dataset.kind = "water";
  heroSlot.replaceChildren(S.draft.picEl()); nameEl.textContent = "Water"; chips.replaceChildren();
  drawWaterDetail(); amt.set("1"); minus.disabled = true; plus.disabled = false;
  render();
  void w;
}
function drawWaterDetail() {
  const d = S.draft, w = life.dayInfo(S.date).water;
  detail.textContent = `${d.portion(d.qty)} · ${w + d.qty} of ${waterGoal()} today`;
}
function commitWater() {
  const n = S.draft.qty, date = S.date;
  life.addWater(date, n);
  setUndo({ op: "water", date, n });
  S.draft = null; S.sheet = null; success();
  render();
}
function exKcal(d) { return life.exerciseKcal(ACTS[d.act].met, d.min); }
function openExercise() {
  tap();
  const last = store.kv.get("plateLastAct", 0);
  S.draft = { kind: "exercise", act: last, min: 30, qty: 1, per: { kcal: 0, p: 0, c: 0, f: 0 }, picEl: () => iconPic(ICON.run, "red"), time: hhmm(now().getTime()) };
  S.draft.kcal = exKcal(S.draft);
  S.sheet = "exercise"; paneEdit.dataset.kind = "exercise";
  heroSlot.replaceChildren(S.draft.picEl());
  chips.replaceChildren(...ACTS.map((a, i) => h("button", { class: "chip t15" + (i === last ? " on" : ""), onclick: (e) => pickAct(i, e.currentTarget) }, a.label)));
  drawExercise();
  render();
  requestAnimationFrame(() => chips.querySelector(".on")?.scrollIntoView({ inline: "center", block: "nearest" }));
}
function pickAct(i, el) {
  tap(); S.draft.act = i; S.draft.kcal = exKcal(S.draft);
  chips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === el));
  el.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  drawExercise(); render();
}
function drawExercise() {
  const d = S.draft;
  nameEl.textContent = ACTS[d.act].label;
  detail.textContent = `${d.min} min, ${fmt(d.kcal)} kcal burned`;
  amt.set(String(d.min));
  minus.disabled = d.min <= 5; plus.disabled = d.min >= 240;
}
function stepMinutes(dir) {
  const d = S.draft, step = d.min >= 60 ? 10 : 5;
  const m = Math.min(240, Math.max(5, d.min + dir * (dir < 0 && d.min > 60 ? 10 : step)));
  if (m === d.min) return;
  d.min = m; d.kcal = exKcal(d); tap();
  drawExercise(); render();
}
function commitExercise() {
  const d = S.draft, date = S.date;
  const ex = life.addExercise(date, { name: ACTS[d.act].name, min: d.min, kcal: d.kcal });
  store.kv.set("plateLastAct", d.act);
  setUndo({ op: "exercise", date, id: ex.id });
  S.draft = null; S.sheet = null; success();
  render();
}

timeIn.addEventListener("change", () => { if (S.draft) S.draft.time = timeIn.value || S.draft.time; });
timeIn.addEventListener("focus", () => timeIn.classList.add("open"));
timeIn.addEventListener("blur", () => timeIn.classList.remove("open"));

function tsFor(date, t) { const [hh, mm] = (t || "12:00").split(":").map(Number); const d = new Date(date + "T00:00"); d.setHours(hh, mm, 0, 0); return d.getTime(); }
function newLine(d, date) {
  const f = d.food, q = d.qty, ts = tsFor(date, d.time);
  return { id: "e" + uid(), date, ts, meal: mealFor(new Date(ts)), name: f.fullName, foodId: f.id, amount: f.servingG * q, unit: f.unit, qty: q,
    kcal: r1(f.per.kcal * q), p: r1(f.per.p * q), c: r1(f.per.c * q), f: r1(f.per.f * q), dish: dishKey(f.fullName), source: "plate" };
}
function bumpQuick(id) {
  const q = quick();
  if (q.includes(id)) return;
  store.kv.set("plateQuick", [id, ...q].slice(0, 5));
}
function commitAdd() {
  const d = S.draft, date = S.date;
  const from = heroRect();
  quickRow.querySelectorAll(".away").forEach((b) => b.classList.remove("away"));
  const e = store.addEntry(newLine(d, date));
  bumpQuick(d.food.id);
  setUndo({ op: "add", id: e.id });
  S.draft = null; S.sheet = null;
  success();
  hold(groupKey(e));
  render();
  flyTo(from, slotRect(date, groupKey(e)), null, { curve: true, pic: d.picEl(), done: () => release(groupKey(e)) });
}
function commitSave() {
  const d = S.draft, e = store.entry(d.entryId); if (!e) return closeSheet();
  const before = { ...e };
  const q = d.qty, ts = tsFor(e.date, d.time);
  const from = heroRect();
  store.updateEntry(e.id, { qty: q, ts, meal: mealFor(new Date(ts)), amount: e.amount ? (e.amount / qtyOf(e)) * q : e.amount,
    kcal: r1(d.per.kcal * q), p: r1(d.per.p * q), c: r1(d.per.c * q), f: r1(d.per.f * q) });
  setUndo({ op: "edit", before });
  S.draft = null; S.sheet = null;
  hold(groupKey(e));
  render();
  flyTo(from, slotRect(e.date, groupKey(e)), null, { curve: true, pic: d.picEl(), done: () => release(groupKey(e)) });
}
function commitRemove() {
  const d = S.draft, e = store.entry(d.entryId); if (!e) return closeSheet();
  const from = heroRect();
  setUndo({ op: "remove", before: { ...e } });
  store.deleteEntry(e.id);
  S.draft = null; S.sheet = null;
  render();
  const qb = e.foodId && quickRow.querySelector(`[data-id="${CSS.escape(e.foodId)}"]`);
  flyTo(from, qb ? quickTarget(qb) : null, null, { pic: picFor(d), fade: !qb });
}
function closeSheet() {
  const d = S.draft, kind = S.sheet;
  const from = (kind === "add" || kind === "edit") ? heroRect() : null;
  document.activeElement?.blur?.();
  S.draft = null; S.sheet = null;
  if (kind === "photo" && S.photo?.state !== "working") S.photo = null;
  sIn.value = "";
  render();
  if (!from || !d) return;
  if (kind === "edit") { hold(d.key); flyTo(from, slotRect(S.date, d.key), null, { pic: picFor(d), done: () => release(d.key) }); return; }
  if (d.origin === "quick" && d.fromEl?.isConnected) return flyTo(from, quickTarget(d.fromEl), null, { pic: picFor(d), done: () => d.fromEl.classList.remove("away") });
  // from search: shrink into the search field
  flyTo(from, fieldTarget(), null, { pic: picFor(d), fade: true });
}
const picFor = (d) => d.picEl();

// ---------- photo of a meal: the AI companion reads it and logs the foods, without leaving Plate ----------
const aiReady = () => chain().some((c) => { const s = status(c.id); return c.on && (s.ok || s.cool); });
function openCamera() {
  tap();
  // a photo is still being read, or failed while its sheet was closed: show that one first
  if (S.photo?.state === "working" || S.photo?.state === "failed") return showPhoto();
  // say what is missing before the picture is taken, not after
  if (!aiReady() || !navigator.onLine) { S.photo = { state: "setup", offline: !navigator.onLine }; return showPhoto(); }
  camIn.click();
}
function showPhoto() { S.sheet = "photo"; drawPhoto(); render(); }
camIn.addEventListener("change", async () => {
  const f = camIn.files[0]; camIn.value = ""; if (!f) return;
  const p = S.photo = { state: "working", date: S.date, shot: null, ids: [], msgs: [], note: "" };
  showPhoto();
  try { p.shot = await shrink(f); } catch { return photoFailed(p, "This picture can't be opened", "Try taking it again."); }
  readPhoto(p);
});
async function readPhoto(p) {
  p.state = "working"; p.note = "";
  if (S.photo === p && S.sheet === "photo") drawPhoto();
  render();
  const before = new Set(store.messages(p.date).map((m) => m.id));
  await agent.send(p.date, { imageData: p.shot.data, imageThumb: p.shot.thumb });
  const fresh = store.messages(p.date).filter((m) => !before.has(m.id)), reply = fresh.find((m) => m.role === "assistant");
  p.msgs = fresh.map((m) => m.id);
  p.ids = (reply?.entryIds || []).filter((id) => store.entry(id));
  if (p.ids.length) {
    p.state = "done"; p.note = reply.via ? reply.text : ""; success();
    if (S.sheet === "photo") drawPhoto(); else { S.photo = null; setUndo({ op: "photo", ids: p.ids }); }
    return render();
  }
  if (reply?.via) return photoFailed(p, "No food added", reply.text);
  if (!navigator.onLine) return photoFailed(p, "You're offline", "Try again when you have internet.");
  const rejected = chain().some((c) => c.on && status(c.id).txt === "key rejected");
  photoFailed(p, "Couldn't read the photo", rejected ? "An AI key was rejected. Check your keys in settings." : "The AI service didn't answer. Try again in a moment.", rejected);
}
function photoFailed(p, title, text, settings = false) {
  Object.assign(p, { state: "failed", title, text, settings });
  if (!S.sheet && !S.week) return showPhoto();
  if (S.sheet === "photo") drawPhoto();
  render();
}
function retryPhoto() {
  const p = S.photo;
  p.msgs.forEach((id) => store.deleteMessage(id)); // the failed try shouldn't stay in Fuel's chat
  clearCooldowns();
  readPhoto(p);
}
function removePhotoFoods() {
  const gone = S.photo.ids.map((id) => store.entry(id)).filter(Boolean).map((e) => ({ ...e }));
  setUndo({ op: "removeAll", gone });
  S.photo = null; S.sheet = null;
  gone.forEach((e) => store.deleteEntry(e.id));
  render();
}
function drawPhoto() {
  const p = S.photo; if (!p) return;
  const btn = (label, cls, onclick) => h("button", { class: `btn t17 ${cls}`, onclick }, label);
  const link = (label, cls, href) => h("a", { class: `btn t17 ${cls}`, href }, label);
  panePhoto.dataset.state = p.state;
  shotEl.replaceChildren(p.shot ? pic(p.shot.thumb, "Your photo") : h("span", { class: "iconart", html: ICON.camera }));
  phRows.replaceChildren();
  if (p.state === "setup") {
    phTitle.textContent = p.offline ? "You're offline" : "Photos need an AI key";
    phSub.textContent = p.offline ? "Reading a photo needs internet. Add a food works without it." : "Add one in Studio's settings and Plate can work out the calories from a photo.";
    phBtns.replaceChildren(p.offline ? btn("OK", "main", () => closeSheet()) : link("Open settings", "main", "studio/?open=settings"));
  } else if (p.state === "working") {
    phTitle.textContent = "Looking at your meal";
    phSub.textContent = "You can close this. The foods will land on your plate.";
    phBtns.replaceChildren();
  } else if (p.state === "failed") {
    phTitle.textContent = p.title; phSub.textContent = p.text;
    phBtns.replaceChildren(p.settings ? link("Settings", "grey", "studio/?open=settings") : btn("New photo", "grey", () => { S.photo = null; closeSheet(); openCamera(); }),
      p.shot ? btn("Try again", "main", () => retryPhoto()) : btn("Close", "main", () => closeSheet()));
  } else {
    const es = p.ids.map((id) => store.entry(id)).filter(Boolean);
    phTitle.textContent = `Added ${es.length} ${es.length === 1 ? "food" : "foods"}`;
    phSub.textContent = `${fmt(es.reduce((a, e) => a + e.kcal, 0))} kcal`;
    phRows.replaceChildren(...es.map((e) => {
      const name = displayName(e);
      const row = h("button", { class: "row", onclick: () => openEdit(e.id, row) },
        h("span", { class: "rt menu" }, h("span", { class: "t17 rn" }, name), h("span", { class: "t13 grey" }, `${fmt(e.amount)} ${e.unit}`)),
        h("span", { class: "t15 grey rk" }, `${fmt(e.kcal)} kcal`),
        h("span", { class: "rchev", html: ICON.chev }));
      return row;
    }), p.note ? h("div", { class: "phnote t13 grey" }, p.note) : "");
    phBtns.replaceChildren(btn("Remove", "grey", () => removePhotoFoods()), btn("Done", "main", () => closeSheet()));
  }
}

// ---------- list ("Eaten today") ----------
function openList() {
  S.sheet = "list";
  const isToday = S.date === todayIso();
  listTitle.textContent = isToday ? "Eaten today" : `Eaten on ${new Date(S.date + "T12:00").toLocaleDateString("en-US", { weekday: "long" })}`;
  drawList();
  render();
}
function drawList() {
  const ls = lines(S.date);
  listRows.replaceChildren(...ls.map((e) => {
    const name = displayName(e), q = qtyOf(e);
    const row = h("button", { class: "row", onclick: () => openEdit(e.id, row) },
      h("span", { class: "rp" }, foodPic(artFor(e), name, e.dish)),
      h("span", { class: "rt" }, h("span", { class: "t17 rn" }, q > 1 ? `${q} × ${name}` : name), h("span", { class: "t13 grey" }, timeLabel(e.ts))),
      h("span", { class: "t15 grey rk" }, `${fmt(e.kcal)} kcal`),
      h("span", { class: "rchev", html: ICON.chev }));
    return row;
  }));
  if (!ls.length) listRows.append(h("div", { class: "empty" }, h("div", { class: "t17" }, "Nothing eaten yet"), h("div", { class: "t15 grey" }, "Add a food to start the day.")));
}

// ---------- menu ----------
function openMenu() { tap(); S.week = false; S.sheet = "menu"; render(); }

// ---------- search ----------
function openSearch() {
  S.sheet = "search";
  sIn.value = "";
  drawResults();
  render();
  sIn.focus({ preventScroll: true });
}
function drawResults() {
  const q = sIn.value.trim().toLowerCase();
  sClear.style.visibility = q ? "visible" : "hidden";
  const words = q.split(/\s+/).filter(Boolean);
  const list = !q ? ALL : ALL.filter((f) => words.every((w) => (f.name + " " + f.fullName).toLowerCase().split(/[^a-z0-9]+/).some((t) => t.startsWith(w))));
  const rows = list.slice(0, 120).map((f) => {
    const row = h("button", { class: "row", onclick: () => { document.activeElement?.blur?.(); openAdd(f, { from: row, origin: "search" }); } },
      h("span", { class: "rp" }, foodPic(f.art, f.name, dishKey(f.fullName))),
      h("span", { class: "rt" }, h("span", { class: "t17 rn" }, f.name), h("span", { class: "t13 grey" }, f.portion(1))),
      h("span", { class: "t15 grey rk" }, `${fmt(f.per.kcal)} kcal`));
    return row;
  });
  if (!q) rows.unshift(h("a", { class: "row fuel", href: "studio/" },
    h("span", { class: "rt" }, h("span", { class: "t17 rn" }, "Ask Fuel"), h("span", { class: "t13 grey" }, "Describe a meal or send a photo")),
    h("span", { class: "rchev", html: ICON.chev })));
  results.replaceChildren(...rows);
  if (q && !list.length) results.append(h("div", { class: "empty" },
    h("div", { class: "t17" }, `No food called “${sIn.value.trim()}”`),
    h("div", { class: "t15 grey" }, "Try a simpler word, like rice."),
    h("a", { class: "ask t15", href: `studio/?ask=${encodeURIComponent(sIn.value.trim())}` }, "Ask Fuel instead")));
  results.scrollTop = 0;
}
sIn.addEventListener("input", drawResults);
sIn.addEventListener("keydown", (e) => { if (e.key === "Enter") sIn.blur(); });

// ---------- day / week ----------
function setWeek(on) {
  if (S.week === on) return;
  tap();
  if (S.sheet) { S.draft = null; S.sheet = null; }
  S.week = on;
  if (!on) S.date = S.date || todayIso();
  render();
}
function openDay(date) { tap(); S.week = false; S.date = date; render(); }

// ---------- undo ----------
function setUndo(u) {
  S.undo = u;
  clearTimeout(S.undoTimer);
  S.undoTimer = setTimeout(() => { S.undo = null; render(); }, 5000);
}
function doUndo() {
  const u = S.undo; if (!u) return;
  tap();
  if (u.op === "add") store.deleteEntry(u.id);
  if (u.op === "photo") u.ids.forEach((id) => store.deleteEntry(id));
  if (u.op === "removeAll") u.gone.forEach((e) => store.addEntry(e));
  if (u.op === "remove") store.addEntry(u.before);
  if (u.op === "edit") store.updateEntry(u.before.id, u.before);
  if (u.op === "water") life.setWater(u.date, life.dayInfo(u.date).water - u.n);
  if (u.op === "exercise") life.deleteExercise(u.date, u.id);
  S.undo = null; clearTimeout(S.undoTimer);
  render();
}

// ---------- flying pictures ----------
function rectOf(el) { if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; }
function heroRect() { const s = X(156); return { x: appLeft() + X(201) - s / 2, y: appTop() + sheetTop("add") + X(565 - 446) - s / 2, w: s, h: s }; }
function quickTarget(b) { const i = [...quickRow.children].indexOf(b); const s = X(58); return { x: appLeft() + X(61 + i * 70) - s / 2, y: appTop() + sheetTop(null) + X(804 - 690) - s / 2, w: s, h: s }; }
function fieldTarget() { return { x: appLeft() + X(53) - 6, y: appTop() + sheetTop(null) + X(708 - 690 + 24) - 6, w: 12, h: 12 }; }
const holds = new Set();
function hold(key) { holds.add(key); requestAnimationFrame(() => { const el = foodsLayer.querySelector(`[data-k="${CSS.escape(key)}"]`); if (el) { el.dataset.hold = 1; el.style.opacity = "0"; } }); }
function release(key) { holds.delete(key); const el = foodsLayer.querySelector(`[data-k="${CSS.escape(key)}"]`); if (el) { delete el.dataset.hold; el.style.transition = "none"; el.style.opacity = ""; void el.offsetWidth; el.style.transition = ""; } }
/** one picture moves from a to b. While it flies, the real one at the destination (slot) is hidden. */
function flyTo(a, b, slot, { curve = false, done, pic: picEl, fade = false } = {}) {
  if (!a || (!b && !fade)) { if (slot) slot.style.opacity = ""; done?.(); return; }
  const el = h("div", { class: "flyer" }, picEl || slot?.firstChild?.cloneNode(true) || h("span"));
  if (slot) slot.style.opacity = "0";
  Object.assign(el.style, { left: a.x + "px", top: a.y + "px", width: a.w + "px", height: a.h + "px" });
  fly.append(el);
  const to = b || { x: a.x + a.w * 0.3, y: a.y + a.h * 0.3, w: a.w * 0.4, h: a.h * 0.4 };
  const dx = to.x - a.x, dy = to.y - a.y, sx = to.w / a.w;
  const frames = [{ transform: "translate(0,0) scale(1)", opacity: 1 }];
  if (curve && !RM) frames.push({ transform: `translate(${dx * 0.55}px, ${dy * 0.5 - X(40)}px) scale(${(1 + sx) / 2})`, opacity: 1, offset: 0.5 });
  frames.push({ transform: `translate(${dx}px, ${dy}px) scale(${sx})`, opacity: fade ? 0 : 1 });
  el.style.transformOrigin = "0 0";
  const anim = el.animate(frames, { duration: RM ? 150 : DUR + (curve ? 80 : 0), easing: EASE, fill: "forwards" });
  anim.onfinish = () => { if (slot) slot.style.opacity = ""; done?.(); el.remove(); };
}

// ---------- sheet drag to close ----------
let drag = null;
sheet.addEventListener("pointerdown", (e) => {
  if (!S.sheet || S.sheet === "search") return;
  if (e.target.closest("button, input, .rows")) return;
  drag = { y0: e.clientY, t0: performance.now(), dy: 0, id: e.pointerId };
  sheet.setPointerCapture(e.pointerId);
  sheet.classList.add("dragging");
});
sheet.addEventListener("pointermove", (e) => {
  if (!drag) return;
  drag.dy = Math.max(0, e.clientY - drag.y0) + Math.min(0, e.clientY - drag.y0) * 0.2;
  sheet.style.transform = `translateY(${sheetTop(S.sheet) + drag.dy}px)`;
});
const endDrag = (e) => {
  if (!drag) return;
  const v = drag.dy / Math.max(1, performance.now() - drag.t0);
  const far = drag.dy > (H - sheetTop(S.sheet)) / 2 || (v > 0.6 && drag.dy > 20);
  sheet.classList.remove("dragging");
  drag = null;
  if (far) closeSheet(); else render();
};
sheet.addEventListener("pointerup", endDrag);
sheet.addEventListener("pointercancel", endDrag);

// ---------- feedback ----------
const tap = () => navigator.vibrate?.(8);
const success = () => navigator.vibrate?.([10, 40, 18]);

// ---------- boot ----------
async function boot() {
  try { sessionStorage.setItem("home", "./"); } catch {} // where Studio's back button goes
  await store.init();
  if (Q.has("demo")) await seedDemo(store, { reset: Q.get("demo") === "reset", today: todayIso(), newLine, plateFood });
  else { await migrateFromClassic().catch(() => 0); await migrateExtrasFromClassic().catch(() => 0); }
  S.date = todayIso();
  render();
  requestAnimationFrame(() => app.classList.add("ready"));
  on("entries", () => { render(); if (S.sheet === "list") drawList(); });
  on("kv", () => render());
  on("image", ({ key, rec }) => showDishPic(key, rec));
  const relayout = () => { app.classList.add("noanim"); render(); requestAnimationFrame(() => app.classList.remove("noanim")); };
  addEventListener("resize", relayout);
  // iOS reports the status bar's height only after a home-screen launch has drawn, without a resize event.
  // #app then changes height; without this the sheet keeps its old place and hangs off the bottom of the screen.
  new ResizeObserver(() => { if (app.clientHeight !== H) relayout(); }).observe(app);
  // a new day starts empty: check when the app comes back
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !S.week && S.date !== todayIso() && !S.sheet) { S.date = todayIso(); render(); } });
  window.__plate = { S, render, store, openAdd, openEdit, openList, openSearch, setWeek, openDay, plateFood, now };
}
boot();
