// FuelTrack. This file: the shared parts, "Add to today", searching, the sheets, Profile and the tabs. Every other screen has its own file.
// Uses the same diary as Plate and Studio.
import * as store from "../studio/src/core/store.js";
import { on } from "../studio/src/core/bus.js";
import { uid, iso, addDays, mealFor, r1 } from "../studio/src/core/util.js";
import * as life from "../studio/src/core/life.js";
import { dishKey, scale, searchFoods } from "../studio/src/data/foods.js";
import { migrateFromClassic, migrateExtrasFromClassic } from "../studio/src/core/migrate.js";
import { plateFood, artFor, displayName } from "../plate/foods.js";
import { seedDemo } from "../plate/demo.js";
import { Spring, Roll, toss, RM } from "./motion.js";
import { Tiffin } from "./tiffin.js";
import { play, wake, setSound } from "./sound.js";
import { makeProgress } from "./progress.js";
import { makeActivity } from "./activity.js";
import { makeHome } from "./home.js";
import { openScan } from "./scan.js";
import { openMeal, intact } from "./meal.js";
import { hasKey } from "./see.js";
import { openSetup } from "./setup.js";

const Q = new URLSearchParams(location.search);
const PREVIEW = !!window.FUELTRACK_PREVIEW; // the shared preview: sample diary, and no Studio beside it
const NOW0 = Q.get("now") ? new Date(Q.get("now")) : null, T0 = Date.now();
const now = () => (NOW0 ? new Date(NOW0.getTime() + Date.now() - T0) : new Date());
const today = () => iso(now());

// ---------- helpers ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
const P = {
  home: '<path d="M4 11.5 12 4l8 7.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M10 20v-5h4v5"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>',
  chart: '<path d="M5 20v-7M12 20V5M19 20v-10"/>', run: '<path d="M4 15.5V9l4 2.5 5 .5 7 3.5v3H5.500A1.500 1.500 0 0 1 4 17z"/><path d="M10 12l1.500-2M13 13l1.500-2"/>', more: '<path d="M5 7h14M5 12h14M5 17h9"/>', search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 4.500 4.500"/>',
  cam: '<path d="M4 8.500A1.500 1.500 0 0 1 5.500 7H8l1.500-2.500h5L16 7h2.500A1.500 1.500 0 0 1 20 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500z"/><circle cx="12" cy="13" r="3.300"/>', bar: '<path d="M4 6v12M8 6v12M11 6v12M15 6v12M20 6v12"/>', chat: '<path d="M5 5h14a1.500 1.500 0 0 1 1.500 1.500v8A1.500 1.500 0 0 1 19 16h-7l-5 4v-4H5a1.500 1.500 0 0 1-1.500-1.500v-8A1.500 1.500 0 0 1 5 5z"/>',
  play: '<path d="M8 5.500v13l10-6.500z"/>', cal: '<path d="M5 6.500h14V20H5zM5 11h14M9 4v4M15 4v4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500a7.500 7.500 0 0 1 15 0"/>', flame: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3.500 2-4.500 0 1.500 1 2.500 2 2.500 2 0 1-5 2-9z"/>', scan: '<path d="M4 8.500V6a2 2 0 0 1 2-2h2.500M15.500 4H18a2 2 0 0 1 2 2v2.500M20 15.500V18a2 2 0 0 1-2 2h-2.500M8.500 20H6a2 2 0 0 1-2-2v-2.500M8 12h8"/>',
  share: '<path d="M12 15V3.500M8 7l4-4 4 4"/><path d="M5 12v6.500A1.500 1.500 0 0 0 6.500 20h11a1.500 1.500 0 0 0 1.500-1.500V12"/>', bolt: '<path d="M13 3 5.500 13.500H11L10 21l8-11h-5.500z"/>', tag: '<path d="M4 5.500V12l8.500 8 7.500-7.500L11.500 4H5.500A1.500 1.500 0 0 0 4 5.500z"/><path d="M8.300 8.300v.01"/>', pen: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/>', photo: '<path d="M5.500 4h13A1.500 1.500 0 0 1 20 5.500v13a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18.500v-13A1.500 1.500 0 0 1 5.500 4z"/><circle cx="9" cy="9" r="1.500"/><path d="m5 18 5-5 3 3 2.500-2.500L19 17"/>', save: '<path d="M7 4h10v16l-5-4-5 4z"/>', lift: '<path d="M8.500 12h7M8.500 7.500v9M15.500 7.500v9M5 9.500v5M19 9.500v5"/>', check: '<path d="m6.500 12.500 3.500 3.500 7.500-8"/>', lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  leaf: '<path d="M4 20C4 10 10 4 20 4c0 10-6 16-16 16zM4 20 14 10"/>', num: '<path d="M9 4 7 20M17 4l-2 16M4 9h16M4 15h16"/>', chev: '<path d="m9 5 7 7-7 7"/>', back: '<path d="m15 5-7 7 7 7"/>', undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5.500 5.500 0 0 1 0 11H9"/>',
  Breakfast: '<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 5v4M5 10l2 2M19 10l-2 2"/>', Lunch: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>', Snacks: '<path d="M6 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM17 10h1.500a2.500 2.500 0 0 1 0 5H17M9 5V3M13 5V3"/>', Dinner: '<path d="M19 14.500A8 8 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>',
};
const icon = (n) => { const s = h("span", { html: `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>` }); return s.firstChild; };
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const qtyText = (q) => { const w = Math.floor(q), half = q % 1; return half ? `${w || ""}½` : String(w); };
const MEALS = ["Breakfast", "Lunch", "Snacks", "Dinner"];
const TONES = ["#D9480F", "#0B6B66", "#8A5BE0", "#B7791F", "#C2255C", "#2B6CB0"];

// ---------- foods ----------
const mine = (id) => { const f = life.myFoods().find((x) => x.id === id); if (!f) return null; const sg = f.servingG || 100; return { id, name: f.name, fullName: f.name, art: null, unit: f.unit || "g", servingG: sg, per: scale(f, sg), portion: (q) => `${fmt(sg * q)} ${f.unit || "g"}` }; };
const getFood = (id) => plateFood(id) || mine(id);
function pic(art, name, dish, photo) {
  const el = h("span", { class: "pic" }); if (photo) { el.className = "pic photo"; el.append(h("img", { src: photo, alt: "", draggable: "false" })); return el; }
  const show = (src) => { el.className = "pic"; el.replaceChildren(h("img", { src, alt: "", draggable: "false" })); };
  if (art) show(art);
  else {
    el.className = "pic none"; el.style.setProperty("--tone", TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length]);
    el.append(h("span", { "aria-hidden": "true" }, name.trim()[0]?.toUpperCase() || "?"));
    store.getImage(dish || dishKey(name)).then((r) => r?.url && show(r.url)).catch(() => {});
  }
  return el;
}
const foodPic = (f) => pic(f.art, f.name, dishKey(f.fullName));
const entryPic = (e) => pic(artFor(e), displayName(e), e.dish, e.photo);

const SHELVES = [
  ["Tiffin", ["f-idli", "f-masala-dosa", "f-medu-vada", "f-uthappam", "f-rava-upma", "f-chapati-roti"]],
  ["Rice and curries", ["f-chicken-biryani-dindigul-ambur", "f-sambar", "f-curd-rice", "f-sambar-rice", "f-dal-lentil-curry", "f-rasam", "f-chicken-65", "f-prawn-thokku"]],
  ["Drinks and sides", ["f-filter-coffee-milk-sugar", "f-banana", "f-indian-tea-full-milk-2-tsp-sugar", "f-coconut-chutney", "f-green-salad-mixed"]],
];
const PAIRS = new Set(["f-idli", "f-medu-vada"]); // their pictures show two pieces
const USUAL = {
  Breakfast: ["f-idli", "f-filter-coffee-milk-sugar", "f-masala-dosa", "f-sambar", "f-medu-vada", "f-rava-upma"], Lunch: ["f-chicken-biryani-dindigul-ambur", "f-curd-rice", "f-sambar-rice", "f-rasam", "f-chicken-65", "f-dal-lentil-curry"],
  Snacks: ["f-indian-tea-full-milk-2-tsp-sugar", "f-medu-vada", "f-banana", "f-filter-coffee-milk-sugar", "f-green-salad-mixed", "f-idli"], Dinner: ["f-chapati-roti", "f-dal-lentil-curry", "f-masala-dosa", "f-prawn-thokku", "f-idli", "f-curd-rice"],
};
/** what this person eats at this meal, most often first, then the usual dishes */
function favourites(meal) {
  const from = addDays(today(), -45), n = new Map();
  for (const e of store.allEntries()) if (e.foodId && e.meal === meal && e.date >= from && getFood(e.foodId)) n.set(e.foodId, (n.get(e.foodId) || 0) + 1);
  return [...new Set([...[...n].sort((a, b) => b[1] - a[1]).map((x) => x[0]), ...USUAL[meal]])].slice(0, 8).map(getFood).filter(Boolean);
}

// ---------- state ----------
const S = { tab: "today", meal: null, day: today(), leaf: [] }; // day: the one on Home, which is also where Add writes
const mealNow = () => mealFor(now());
const dayWord = (d) => (d === today() ? "today" : new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }));
const USUAL_TIME = { Breakfast: 8.5, Lunch: 13, Snacks: 16.5, Dinner: 20 };
/** now, or for an earlier day the usual time of that meal */
const addTime = (meal) => { if (S.day === today()) return now().getTime(); const d = new Date(S.day + "T00:00"); d.setMinutes(USUAL_TIME[meal] * 60); return d.getTime(); };
const lines = () => store.entries(S.day).filter((e) => !hidden.has(e.id));
const hidden = new Set(); // logged, but still in the air
function line(food, qty, meal, ts = addTime(meal)) {
  const per = food.per;
  return { id: "e" + uid(), date: S.day, ts, meal, name: food.fullName, foodId: food.id, amount: food.servingG * qty, unit: food.unit, qty,
    kcal: r1(per.kcal * qty), p: r1(per.p * qty), c: r1(per.c * qty), f: r1(per.f * qty), dish: dishKey(food.fullName), source: "plate" };
}
const share = (kcal) => {
  const x = kcal / (store.goals().kcal || 2000);
  return x < 0.04 ? "a nibble of your day" : x < 0.075 ? "a small part of your day" : x < 0.13 ? "about a tenth of your day" : x < 0.225 ? "about a fifth of your day" : x < 0.29 ? "about a quarter of your day" : x < 0.42 ? "about a third of your day" : x < 0.6 ? "about half of your day" : "most of your day";
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);
function mostly(m) {
  const parts = [["protein", m.p * 4], ["carbs", m.c * 4], ["fat", m.f * 9]].sort((a, b) => b[1] - a[1]), sum = parts.reduce((a, x) => a + x[1], 0);
  if (sum < 4) return "";
  return parts[1][1] > sum * 0.32 ? `Mostly ${parts[0][0]} and ${parts[1][0]}.` : `Mostly ${parts[0][0]}.`;
}

// ---------- parts every screen uses ----------
const app = document.getElementById("app");
const plusI = () => h("i", {}, icon("plus"));
const header = ({ left, title, sub, right }) => h("div", { class: "head" }, left || h("span"), h("div", {}, h("div", { class: "ttl" }, title), h("div", { class: "stl" }, sub)), right || h("span"));
const closeB = () => h("button", { class: "round", "aria-label": "Close", onclick: () => closeSheet() }, icon("x"));
async function sendOut(text) {
  try { if (navigator.share) return await navigator.share({ text }); await navigator.clipboard.writeText(text); toast({ title: "Copied", text, icon: "share" }); }
  catch (e) { if (e.name !== "AbortError") toast({ title: "Couldn't share", text: "Try again", icon: "share" }); }
}
/** Where added food flies to: the dial on Home, or the + button on other screens. */
const spot = {
  get visible() { return !document.hidden; }, lookAt() {}, openWide() {}, hop() { this.gulp(); },
  mouth() { if (S.tab === "today") { const r = home.dome(); return { left: r.left + r.width / 2 - 30, top: r.top + r.height * 0.3, width: 60, height: 60 }; } return plusB.firstChild.getBoundingClientRect(); },
  gulp() { if (S.tab === "today") return home.nudge(); plusB.classList.remove("hit1"); void plusB.offsetWidth; plusB.classList.add("hit1"); },
};
const openEntry = (e) => (intact(e) ? openMeal(ui, { title: e.name, items: e.items, photo: e.photo, sure: e.sure, entry: e }) : openFood({ entry: e }));

const foodCard = (f, i, getMeal) => {
  const p = foodPic(f);
  return h("div", { class: "food", style: `--i:${i}` },
    h("button", { class: "open", "aria-label": `${f.name}, ${fmt(f.per.kcal)} kcal. Choose the amount`, onclick: () => { play.food(f.id); openFood({ food: f, meal: getMeal() }); } }, p, h("span", { class: "nm" }, f.name), h("span", { class: "kc" }, `${fmt(f.per.kcal)} kcal`)),
    h("button", { class: "add", "aria-label": `Add ${f.name} to ${getMeal().toLowerCase()}`, onclick: () => addNow(f, getMeal(), p) }, plusI()));
};

/** Save at once; the picture flies into the tiffin, and the numbers turn when it lands. */
function addNow(f, meal, fromEl) {
  const e = line(f, 1, meal);
  hidden.add(e.id); store.addEntry(e);
  play.food(f.id);
  feed([{ pic: foodPic(f), from: fromEl.getBoundingClientRect() }], spot).then(() => { hidden.delete(e.id); landed([e], f.name); });
}
async function feed(items, tif) {
  if (!tif.visible) return;
  tif.lookAt(items[0].from, 420);
  await Promise.all(items.map(async (it, i) => {
    tif.openWide();
    await toss(it.pic, it.from, tif.mouth(), { delay: 90 + i * 150, spin: i % 2 ? -160 : 200 });
    tif.gulp(); play.eat();
  }));
}
function landed(es, title) {
  const kcal = es.reduce((a, e) => a + e.kcal, 0), d = es[0].date;
  render();
  toast({ title, text: `${fmt(kcal)} kcal, in ${es[0].meal.toLowerCase()}${d === today() ? "" : " on " + dayWord(d)}`, pic: es.length === 1 ? entryPic(es[0]) : null, undo: () => { es.forEach((e) => store.deleteEntry(e.id)); play.unfood(es[0].foodId || es[0].id); } });
}
const says = new WeakMap();
function say(el, text) { el.textContent = text; el.classList.add("on"); clearTimeout(says.get(el)); says.set(el, setTimeout(() => el.classList.remove("on"), 2300)); }

const sum = () => lines().reduce((a, e) => ({ kcal: a.kcal + e.kcal, p: a.p + e.p, c: a.c + e.c, f: a.f + e.f, n: a.n + 1 }), { kcal: 0, p: 0, c: 0, f: 0, n: 0 });
const leftText = () => { const l = Math.round(store.goals().kcal + life.burned(S.day) - sum().kcal); return l < 0 ? `${fmt(-l)} kcal over` : `${fmt(l)} kcal left`; };
function render(first) {
  const t = sum(), g = store.goals();
  home.draw(first); for (const T of [leafT, move.T]) T.fills(t.p / g.p, t.c / g.c, t.f / g.f, first);
  leftOnAdd.textContent = `${cap(dayWord(S.day))}: ${leftText()}`; seg.draw();
  if (S.tab === "progress") prog.draw(); if (S.tab === "activity" || first) move.draw(first);
}
function remove(e) {
  const copy = { ...e }; store.deleteEntry(e.id); play.unfood(e.foodId || e.dish);
  toast({ title: `${displayName(copy)} removed`, text: `${fmt(copy.kcal)} kcal back`, pic: entryPic(copy), undo: () => { store.addEntry(copy); play.food(copy.foodId || copy.dish); } });
}
function water(d, date) { const w = life.dayInfo(date).water; if (w + d < 0) return; life.addWater(date, d); play.water(Math.min(10, w + d)); }

// ---------- toast ----------
const toastEl = h("div", { class: "toast", role: "status" }); let toastT = 0;
function toast({ title, text, pic: p, icon: ic = "leaf", undo }) {
  const hide = () => toastEl.classList.remove("on");
  toastEl.replaceChildren(p || h("span", { class: "em" }, icon(ic)), h("div", { class: "t" }, h("span", { class: "b" }, title), h("span", { class: "sm" }, text)), undo ? h("button", { onclick: () => { hide(); undo(); } }, "Undo") : "");
  toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(hide, 5000);
}

// ---------- "Add to today": the sheet behind the + ----------
function openAdd() {
  play.open(); S.meal = null; const f = favourites(mealNow())[0], tile = (ic, t, run) => h("button", { class: "card way", onclick: () => { closeSheet(true); run(); } }, h("i", {}, icon(ic)), h("span", { class: "sm b" }, t));
  openSheet("Add food or exercise", [h("div", { class: "sheettop" }, h("div", {}, h("h2", {}, `Add to ${dayWord(S.day)}`), h("div", { class: "sm soft" }, leftText())), closeB()),
    h("button", { class: "scancard", onclick: () => { closeSheet(true); openScan(ui); } }, h("span", {}, h("i", {}, icon("scan")), h("b", {}, "Scan food"), h("span", { class: "sm" }, "Meal, barcode or label")), h("span", { class: "peep" }, f ? foodPic(f) : null, h("span", { class: "aim" }, h("i"), h("i"), h("i"), h("i")))),
    h("div", { class: "hatch ways3" }, tile("search", "Search foods", () => openSearch()), tile("save", "Saved foods", () => openSaved()), tile("lift", "Log exercise", () => openMove(S.day)))]);
}
/** what this person eats at this meal, then their own foods and saved meals */
function openSaved() {
  play.open(); const m = mealNow(), own = life.myFoods().map((f) => mine(f.id)), meals = life.savedMeals(), rowOf = (f) => { const p = foodPic(f); return h("div", { class: "hit" }, h("button", { class: "open", onclick: () => { play.food(f.id); openFood({ food: f, meal: m }); } }, h("span", { class: "thumb" }, p), h("span", { class: "t" }, h("span", { class: "b" }, f.name), h("span", { class: "sm soft" }, `${f.portion(1)}, ${fmt(f.per.kcal)} kcal`))), h("button", { class: "round", "aria-label": `Add ${f.name}`, onclick: () => { addNow(f, m, p); closeSheet(true); } }, icon("plus"))); };
  const addMeal1 = (s) => { const es = s.items.map((x) => ({ ...line({ per: x, fullName: x.name, id: x.foodId, servingG: x.amount, unit: x.unit }, 1, m), dish: x.dish })); es.forEach((e) => store.addEntry(e)); closeSheet(true); play.done(); landed(es, s.name); };
  openSheet("Saved foods", [h("div", { class: "sheettop" }, h("div", {}, h("h2", {}, "Saved foods"), h("div", { class: "sm soft" }, `Adds to ${m.toLowerCase()}`)), closeB()),
    meals.length ? h("h3", { class: "gap" }, "Saved meals") : null, ...meals.map((s) => h("button", { class: "row line", onclick: () => addMeal1(s) }, h("span", {}, h("span", { class: "b" }, s.name), h("span", { class: "sm soft", style: "display:block" }, s.items.map((x) => x.name).join(", "))), h("span", { class: "b", style: "flex:none" }, `${fmt(s.items.reduce((a, x) => a + x.kcal, 0))} kcal`))),
    own.length ? h("h3", { class: "gap" }, "Your scanned and own foods") : null, ...own.map(rowOf), h("h3", { class: "gap" }, `Usual for ${m.toLowerCase()}`), ...favourites(m).map(rowOf)]);
}

// ---------- search ----------
const addMeal = () => S.meal || mealNow(), leftOnAdd = h("span");
const segEl = (get, set) => { const el = h("div", { class: "seg", role: "group", "aria-label": "Meal" }, MEALS.map((m, i) => h("button", { onclick: () => { set(m); play.pick(i); draw(); } }, m))); const draw = () => [...el.children].forEach((b, i) => b.setAttribute("aria-pressed", MEALS[i] === get())); draw(); return Object.assign(el, { draw }); };
const seg = segEl(addMeal, (m) => { S.meal = m; });
const find = h("input", { id: "find", type: "search", placeholder: "Search foods", "aria-label": "Search foods", autocomplete: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "search", oninput: () => drawHits() });
const clear = h("button", { class: "round", style: "background:none", "aria-label": "Clear search", hidden: true, onclick: () => { find.value = ""; drawHits(); } }, icon("x"));
const rack = h("div", { class: "rack" }, SHELVES.map(([name, ids], s) => h("div", { class: "shelf" }, h("h3", { class: "gap" }, name), h("div", { class: "hatch" }, h("div", { class: "side" }, ids.map(getFood).filter(Boolean).map((f, i) => foodCard(f, i + s * 2, addMeal)))))));
const hits = h("div", { class: "hits", hidden: true });
const vAdd = h("section", { class: "view", id: "view-add", "aria-label": "Search foods" },
  h("div", { class: "dark" }, header({ left: h("button", { class: "round", "aria-label": "Back", onclick: () => go("today") }, icon("back")), title: "Search foods", sub: leftOnAdd, right: h("button", { class: "round", "aria-label": "Scan food", onclick: () => openScan(ui) }, icon("scan")) }), h("div", { class: "find" }, h("div", { class: "f" }, icon("search"), find, clear))),
  h("div", { class: "paper" }, h("div", { class: "nub" }), seg, h("div", { class: "side waysrow" }, h("button", { onclick: () => openLeaf() }, icon("leaf"), "Fill a leaf"), h("button", { onclick: () => openCalories() }, icon("num"), "Just calories"), h("button", { onclick: () => studio("", "Ask Fuel") }, icon("chat"), "Ask Fuel")), rack, hits));
function openSearch() { S.meal = null; find.value = ""; go("add"); }
function drawHits() {
  const q = find.value.trim(); clear.hidden = !q; rack.hidden = !!q; hits.hidden = !q; if (!q) return;
  const found = searchFoods(q, life.myFoods(), 24).map((x) => getFood(x.food.id)).filter(Boolean);
  hits.replaceChildren(...found.map((f) => { const p = foodPic(f); return h("div", { class: "hit" }, h("button", { class: "open", onclick: () => { find.blur(); play.food(f.id); openFood({ food: f, meal: addMeal() }); } }, h("span", { class: "thumb" }, p), h("span", { class: "t" }, h("span", { class: "b" }, f.name), h("span", { class: "sm soft" }, `${f.portion(1)}, ${fmt(f.per.kcal)} kcal`))), h("button", { class: "round", "aria-label": `Add ${f.name}`, onclick: () => addNow(f, addMeal(), p) }, icon("plus"))); }));
  if (!found.length) hits.append(h("div", { class: "mid", style: "padding:36px 0" }, h("h2", {}, "Not on the list"), h("p", { class: "soft" }, "Ask Fuel to work it out, or type the calories yourself."), h("button", { class: "go-btn", onclick: () => openCalories(q) }, "Type the calories")));
}
/** chat, AI keys and backup live in Studio */
function studio(page, name) {
  play.pick(1);
  if (PREVIEW) return toast({ title: name, text: "Works in the real app, not in this preview" });
  location.href = "studio/" + (page ? "?open=" + page : "");
}

// ---------- sheets ----------
const veil = h("div", { class: "veil", onclick: () => closeSheet() }), sheet = h("div", { class: "sheet", role: "dialog", "aria-modal": "true", tabindex: "-1" });
let sheetH = 0, backTo = null, onClose = null, sheetOn = false;
const slide = new Spring(1, (v) => { sheet.style.transform = `translateY(${Math.max(-0.02, v) * 100}%)`; }, { time: 0.42, bounce: 0.14 });
/** full pages over the tabs: Scan, Meal detail, Streak. The last one is on top. */
const layers = [];
function sync() { const top = sheetOn ? sheet : layers.at(-1)?.el; for (const v of [home.el, vAdd, prog.el, move.el, vProfile, tabs]) v.inert = !!top; for (const l of layers) l.el.inert = l.el !== top; }
function openLayer(el, { closed } = {}) { layers.push({ el, closed, from: document.activeElement }); el.tabIndex = -1; toastEl.classList.remove("on"); veil.before(el); void el.offsetWidth; el.classList.add("on"); sync(); el.focus({ preventScroll: true }); }
function closeLayer(el, quiet) {
  const i = layers.findIndex((l) => l.el === el); if (i < 0) return; const [l] = layers.splice(i, 1); l.closed?.(); if (!quiet) play.close(); el.classList.remove("on"); el.inert = true; setTimeout(() => el.remove(), RM ? 0 : 420); sync(); if (l.from?.isConnected) l.from.focus({ preventScroll: true });
}
const closeLayers = () => { for (const l of [...layers].reverse()) closeLayer(l.el, true); };
function openSheet(label, nodes, { full = false, closed = null, cls = "" } = {}) {
  if (!sheetOn) backTo = document.activeElement;
  sheetOn = true; onClose = closed; sheet.className = "sheet on" + (full ? " full " + cls : ""); sheet.setAttribute("aria-label", label);
  sheet.replaceChildren(...(full ? [] : [grab()]), ...nodes.filter(Boolean)); sheet.scrollTop = 0; veil.classList.add("on");
  sync(); slide.to(0); sheet.focus({ preventScroll: true });
}
function fillSheet(label, nodes) { sheet.setAttribute("aria-label", label); sheet.replaceChildren(grab(), ...nodes.filter(Boolean)); }
function closeSheet(quiet) {
  if (!sheetOn) return; sheetOn = false; if (!quiet) play.close(); onClose?.(); onClose = null;
  sheet.classList.remove("on"); veil.classList.remove("on"); slide.to(1.02); sync(); backTo?.isConnected && backTo.focus({ preventScroll: true });
}
function grab() {
  const el = h("div", { class: "grab" }); let y0 = null, lastY = 0, lastT = 0, speed = 0;
  el.addEventListener("pointerdown", (e) => { y0 = lastY = e.clientY; lastT = e.timeStamp; speed = 0; sheetH = sheet.offsetHeight; el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", (e) => { if (y0 == null) return; const d = e.clientY - y0; if (e.timeStamp > lastT) speed = (e.clientY - lastY) / (e.timeStamp - lastT); lastY = e.clientY; lastT = e.timeStamp; slide.jump(d > 0 ? d / sheetH : 0); });
  const up = () => { if (y0 == null) return; y0 = null; if (slide.v > 0.33 || (speed > 0.5 && slide.v > 0.03)) closeSheet(); else slide.to(0); };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); return el;
}
addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (sheetOn) closeSheet(); else if (layers.length) closeLayer(layers.at(-1).el); });

// ---------- a food: how much? ----------
function openFood({ food, entry, meal }) {
  const q0 = entry?.qty || 1, known = entry?.foodId && getFood(entry.foodId);
  const per = entry ? { kcal: entry.kcal / q0, p: entry.p / q0, c: entry.c / q0, f: entry.f / q0 } : food.per;
  const name = entry ? displayName(entry) : food.name, id = entry ? entry.foodId || entry.dish : food.id, makePic = () => (entry ? entryPic(entry) : foodPic(food));
  const portion = (q) => { const f = food || (entry.qty ? known : null); return f ? f.portion(q).replace(/\.5\b/, "½") : entry.amount ? `${fmt((entry.amount / q0) * q)} ${entry.unit}` : `${qtyText(q)} ${q === 1 ? "portion" : "portions"}`; };
  let qty = q0, m = entry ? (MEALS.includes(entry.meal) ? entry.meal : "Snacks") : meal;
  const at = new Date(entry ? entry.ts : addTime(meal)), pad = (n) => String(n).padStart(2, "0");
  const time = h("input", { class: "time", type: "time", id: "food-time", "aria-label": "Time", value: `${pad(at.getHours())}:${pad(at.getMinutes())}` });
  const kEl = h("span"), kR = new Roll(kEl), qEl = h("b", { "aria-live": "polite" }), text = h("p", { class: "soft" }), stage = h("div", { class: "stage", "aria-hidden": "true" }), dots = [["p", "protein"], ["c", "carbs"], ["f", "fat"]].map(([k, l]) => { const v = h("span", { class: "b" }); return { k, v, el: h("div", { class: "sm", style: `--d:var(--${k})` }, v, ` ${l}`) }; });
  const less = h("button", { class: "round", "aria-label": "Less", onclick: () => step(-0.5) }, icon("minus")), more = h("button", { class: "round", "aria-label": "More", onclick: () => step(0.5) }, icon("plus"));
  const goBtn = h("button", { class: "go-btn", onclick: commit });
  const step = (d) => { const q = Math.min(20, Math.max(0.5, qty + d)); if (q === qty) return; qty = q; play.step(Math.round(q * 2)); draw(); };
  // the picture swings under the finger
  let x0 = null; const swing = new Spring(0, (v) => { for (const o of stage.children) o.firstChild.style.transform = `rotateY(${v * 38}deg) rotate(${v * 13}deg)`; }, { time: 0.7, bounce: 0.6 });
  stage.addEventListener("pointerdown", (e) => { x0 = e.clientX; stage.setPointerCapture(e.pointerId); play.pick(1); });
  stage.addEventListener("pointermove", (e) => { if (x0 != null) swing.jump(Math.max(-1.6, Math.min(1.6, (e.clientX - x0) / 110))); });
  const drop = () => { if (x0 == null) return; x0 = null; swing.to(0); }; stage.addEventListener("pointerup", drop); stage.addEventListener("pointercancel", drop);
  function draw() {
    const pair = PAIRS.has(id), n = Math.min(5, Math.ceil(pair ? qty / 2 : qty)), half = !pair && qty < 5 && qty % 1; // up to five pictures; the number says the rest
    while (stage.children.length > n) stage.lastChild.remove();
    while (stage.children.length < n) stage.append(h("div", { class: "one" + (stage.children.length ? " new" : "") }, makePic()));
    const w = [210, 158, 128, 116, 108][n - 1], pos = [[[0, 0]], [[-25, 0], [25, 0]], [[-31, 4], [0, -4], [31, 4]], [[-19, -22], [19, -22], [-19, 24], [19, 24]], [[-29, -22], [0, -25], [29, -22], [-15, 24], [15, 24]]][n - 1];
    [...stage.children].forEach((o, i) => { o.style.transform = `translate(${pos[i][0]}%, ${pos[i][1]}%)`; o.firstChild.style.setProperty("--w", Math.min(w, stage.clientHeight ? stage.clientHeight * (n > 3 ? 0.56 : 0.98) : w) + "px"); o.firstChild.style.clipPath = half && i === n - 1 ? "inset(-20% 50% -20% -20%)" : ""; });
    const t = { kcal: per.kcal * qty, p: per.p * qty, c: per.c * qty, f: per.f * qty };
    kR.set(fmt(t.kcal)); qEl.textContent = qtyText(qty); less.disabled = qty <= 0.5; for (const d of dots) d.v.textContent = `${fmt(t[d.k])} g`;
    text.textContent = `${cap(portion(qty))}, ${share(t.kcal)}. ${mostly(t)}`;
    goBtn.textContent = entry ? "Save" : `Add ${fmt(t.kcal)} kcal to ${m.toLowerCase()}`;
  }
  function commit() {
    const [hh, mm] = (time.value || "12:00").split(":").map(Number), d = new Date((entry ? entry.date : S.day) + "T00:00"); d.setHours(hh, mm, 0, 0);
    if (entry) {
      const before = { ...entry };
      store.updateEntry(entry.id, { qty, ts: d.getTime(), meal: m, amount: entry.amount ? (entry.amount / q0) * qty : entry.amount, kcal: r1(per.kcal * qty), p: r1(per.p * qty), c: r1(per.c * qty), f: r1(per.f * qty) });
      closeSheet(true); play.food(id); return toast({ title: `${name} changed`, text: `${fmt(per.kcal * qty)} kcal in ${m.toLowerCase()}`, pic: makePic(), undo: () => store.updateEntry(before.id, before) });
    }
    const e = line(food, qty, m, d.getTime()), from = [...stage.children].map((o) => o.firstChild.getBoundingClientRect());
    hidden.add(e.id); store.addEntry(e); closeSheet(true); play.food(id);
    app.querySelector(".view.on").scrollTo({ top: 0 }); if (S.tab === "add" && rack.hidden) { find.value = ""; drawHits(); }
    feed(from.map((r) => ({ pic: makePic(), from: r })), spot).then(() => { hidden.delete(e.id); landed([e], name + (qty !== 1 ? ` × ${qtyText(qty)}` : "")); });
  }
  const s = segEl(() => m, (x) => { m = x; draw(); });
  openSheet(name, [stage, h("div", { class: "mid" }, h("h2", {}, name), text),
    h("div", { class: "box" }, h("div", { class: "row" }, h("div", { class: "k" }, kEl, h("small", {}, "kcal")), h("div", { class: "stepper" }, less, qEl, more)), h("div", { class: "dots" }, dots.map((d) => d.el))),
    s, h("label", { class: "box row", style: "padding-block:6px" }, h("span", { class: "b" }, "Time"), time),
    entry ? h("div", { class: "two" }, h("button", { class: "go-btn alt", onclick: () => { closeSheet(true); remove(entry); } }, "Remove"), goBtn) : goBtn]);
  draw();
}

// ---------- a ruler you pull sideways ----------
function ruler({ min = 0, max, step, value, label, every = 5, onchange }) {
  const n = Math.round((max - min) / step), val = (i) => Math.round((min + i * step) * 100) / 100;
  const side = h("div", { class: "side", tabindex: "0", role: "slider", "aria-label": label, "aria-valuemin": min, "aria-valuemax": max }, Array.from({ length: n + 1 }, (_, i) => h("i", { class: i % every ? null : "big" })));
  let at = Math.max(0, Math.min(n, Math.round((value - min) / step))), ready = false, ticked = 0; const tell = () => { side.setAttribute("aria-valuenow", val(at)); onchange(val(at)); };
  side.addEventListener("scroll", () => { if (!ready) return; const i = Math.max(0, Math.min(n, Math.round(side.scrollLeft / 10))); if (i !== at) { at = i; const t = performance.now(); if (t - ticked > 28) { ticked = t; play.tick(); } tell(); } });
  side.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (d) { e.preventDefault(); side.scrollLeft = (at + d) * 10; } });
  const el = h("div", { class: "ruler" }, side), start = at; requestAnimationFrame(() => { side.scrollLeft = start * 10; requestAnimationFrame(() => { ready = true; }); }); queueMicrotask(tell); return el;
}
function openCalories(name = "") {
  play.open(); let kcal = 250, m = addMeal(); const k = h("span"), kR = new Roll(k), b = h("button", { class: "go-btn", onclick: () => {
    const title = nm.value.trim() || "Quick calories", e = { ...line({ per: { kcal, p: 0, c: 0, f: 0 }, fullName: title, id: null, servingG: 0, unit: "g" }, 1, m) };
    store.addEntry(e); closeSheet(true); play.done(); landed([e], title);
  } }), text = h("p", { class: "soft" }), nm = h("input", { id: "cal-name", class: "time", style: "text-align:left;flex:1", placeholder: "What was it? (optional)", "aria-label": "Name", maxlength: "60", value: name });
  const draw = () => { kR.set(fmt(kcal)); b.disabled = !kcal; b.textContent = kcal ? `Add ${fmt(kcal)} kcal to ${m.toLowerCase()}` : "Pull the ruler"; text.textContent = kcal ? `${cap(share(kcal))}. Protein, carbs and fat are not counted.` : "Pull the ruler to set the calories."; };
  const r = ruler({ max: 1500, step: 10, value: kcal, label: "Calories", onchange: (v) => { kcal = v; draw(); } });
  openSheet("Just calories", [h("div", { class: "mid" }, h("h2", {}, "Just calories"), text), h("div", { class: "box", style: "text-align:center" }, h("div", { class: "k", style: "font-size:56px" }, k, h("small", {}, "kcal")), r), h("label", { class: "box row", style: "padding-block:6px" }, nm), segEl(() => m, (x) => { m = x; draw(); }), b]);
}

// ---------- activity ----------
const ACTS = [["Walk", "Walking (moderate)"], ["Brisk walk", "Walking (brisk)"], ["Run", "Running (8 km/h)"], ["Cycle", "Cycling (moderate)"], ["Gym", "Strength training"], ["Yoga", "Yoga"], ["Cricket", "Cricket (batting/bowling)"], ["Badminton", "Badminton"], ["Football", "Football / Soccer"], ["Swim", "Swimming (moderate)"], ["HIIT", "HIIT"], ["Dance", "Dancing"], ["Housework", "Housework"]].map(([label, name]) => ({ label, name, met: life.EXERCISES.find((e) => e[0] === name)[1] }));
/** what was done on a day, each with a remove button */
function exerciseRows(date) {
  return h("div", {}, life.dayInfo(date).ex.map((e) => h("div", { class: "row exrow" }, h("span", {}, h("span", { class: "b" }, ACTS.find((x) => x.name === e.name)?.label || e.name), h("span", { class: "soft sm" }, `  ${e.min ? fmt(e.min) + " min, " : ""}${fmt(e.kcal)} kcal`)), h("button", { class: "round", style: "background:none", "aria-label": `Remove ${e.name}`, onclick: () => {
    life.deleteExercise(date, e.id); play.pick(0); toast({ title: "Activity removed", text: `${fmt(e.kcal)} kcal taken off`, icon: "run", undo: () => life.addExercise(date, e) });
  } }, icon("x")))));
}
function openMove(on = S.day) {
  play.open(); let a = ACTS[0], min = 30; const k = h("span"), kR = new Roll(k), text = h("p", { class: "soft" }), kcal = () => life.exerciseKcal(a.met, min);
  const b = h("button", { class: "go-btn", onclick: () => { const date = on, n = kcal(), ex = life.addExercise(date, { name: a.name, min, kcal: n }); closeSheet(true); play.done(); toast({ title: `${a.label}, ${min} min`, text: `${fmt(n)} kcal burned`, icon: "run", undo: () => life.deleteExercise(date, ex.id) }); } });
  const draw = () => { kR.set(String(min)); b.disabled = !min; b.textContent = min ? `Add ${min} min` : "Pull the ruler"; text.textContent = min ? `About ${fmt(kcal())} kcal, worked out from your weight.` : "Pull the ruler to set the minutes."; };
  const chips = h("div", { class: "side chips" }, ACTS.map((x, i) => h("button", { "aria-pressed": String(x === a), onclick: (e) => { a = x; [...chips.children].forEach((c) => c.setAttribute("aria-pressed", c === e.currentTarget)); play.pick(i % 8); draw(); } }, x.label)));
  const r = ruler({ max: 180, step: 5, value: min, label: "Minutes", onchange: (v) => { min = v; draw(); } });
  openSheet("Add activity", [h("div", { class: "mid" }, h("h2", {}, "How long did you move?"), text), chips, h("div", { class: "box", style: "text-align:center" }, h("div", { class: "k", style: "font-size:56px" }, k, h("small", {}, "min")), r), b]);
}

// ---------- fill a banana leaf, then feed it all at once ----------
const leafEl = h("div", { id: "leaf-t" }), leafSay = h("div", { class: "bubble", role: "status" });
const SPOTS = [[50, 46], [30, 56], [70, 56], [16, 42], [84, 42], [40, 28], [61, 28]];
function openLeaf() {
  play.open(); S.leaf = []; let busy = false;
  const m = addMeal(), k = h("span"), kR = new Roll(k), text = h("p", { class: "soft sm" }), on = h("div"), back = h("button", { class: "round", "aria-label": "Take the last one off", onclick: () => { const x = S.leaf.at(-1); if (x) take(x); } }, icon("undo"));
  const leaf = h("div", { class: "leaf" }, h("span", { html: '<svg viewBox="0 0 370 104" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%"><path d="M4 58Q30 10 120 8q130-6 200 18 34 12 46 30-16 26-60 36-90 16-190 8Q30 96 4 58z" fill="#2F8F4E"/><path d="M4 58Q30 10 120 8q130-6 200 18 34 12 46 30-180-10-362 2z" fill="#46A862"/><path d="M4 58q180-12 362-2" stroke="#BFE3A6" stroke-width="4" fill="none"/><path d="M60 54 90 14M110 52l24-42M160 51l22-42M210 51l20-40M260 52l16-34M306 53l10-24M70 60l24 34M120 58l22 42M170 57l18 44M220 57l12 42M270 57l8 36" stroke="#2A7D44" stroke-width="2" opacity=".45"/></svg>' }), on);
  const go2 = h("button", { class: "go-btn", onclick: eat });
  const nodes = new Map();
  function draw(fresh) {
    const t = S.leaf.reduce((a, x) => { for (const y of ["kcal", "p", "c", "f"]) a[y] += x.food.per[y] * x.n; return a; }, { kcal: 0, p: 0, c: 0, f: 0 });
    kR.set(fmt(t.kcal)); text.textContent = S.leaf.length ? `${fmt(t.p)} g protein, ${fmt(t.c)} g carbs, ${fmt(t.f)} g fat` : "Tap the dishes to serve them on the leaf";
    on.replaceChildren(...S.leaf.map((x) => { const s = SPOTS[x.spot]; const b = h("button", { class: x === fresh ? "new" : null, "aria-label": `Take off ${x.food.name}`, style: `left:${s[0]}%;top:${s[1]}%;z-index:${s[1]};${x.air ? "opacity:0" : ""}`, onclick: () => take(x) }, foodPic(x.food), x.n > 1 ? h("span", { class: "cnt" }, x.n) : null); nodes.set(x, b); return b; }));
    const n = S.leaf.reduce((a, x) => a + x.n, 0); go2.disabled = !n; go2.textContent = n ? `Add ${fmt(t.kcal)} kcal to ${m.toLowerCase()}` : "Pick a dish first"; back.style.visibility = n ? "" : "hidden";
  }
  function take(x) { if (busy) return; if (--x.n < 1) S.leaf = S.leaf.filter((y) => y !== x); play.unfood(x.food.id); draw(); }
  function put(f, el) {
    if (busy) return; let x = S.leaf.find((y) => y.food.id === f.id);
    if (!x) { const free = SPOTS.findIndex((_, i) => !S.leaf.some((y) => y.spot === i)); if (free < 0) return say(leafSay, "The leaf is full"); x = { food: f, n: 0, spot: free, air: !RM }; S.leaf.push(x); }
    x.n++; play.food(f.id); draw(); const from = el.getBoundingClientRect(), to = nodes.get(x).getBoundingClientRect(); leafT.lookAt(to, 500);
    toss(foodPic(f), from, to, { lift: 60, ms: 360, spin: 0 }).then(() => { x.air = false; if (sheetOn && !busy) draw(x); });
  }
  async function eat() {
    if (busy) return; busy = true; S.leaf.forEach((x) => { x.air = false; }); draw(); go2.disabled = true;
    const es = S.leaf.map((x) => line(x.food, x.n, m)), title = es.length === 1 ? displayName(es[0]) : `A leaf of ${es.length} dishes`;
    es.forEach((e) => { hidden.add(e.id); store.addEntry(e); });
    const items = S.leaf.map((x) => { const from = nodes.get(x).getBoundingClientRect(); return { pic: foodPic(x.food), from }; }); setTimeout(() => { on.style.opacity = 0; }, 60);
    await feed(items, leafT); es.forEach((e) => hidden.delete(e.id)); play.done(); landed(es, title); say(leafSay, es.length > 1 ? "A full leaf. Lovely" : "Still warm. Lovely");
    setTimeout(() => { closeSheet(true); go("today"); }, RM ? 300 : 1100);
  }
  const all = SHELVES.flatMap((s) => s[1]).map(getFood).filter(Boolean);
  openSheet("Fill a leaf", [h("div", { class: "leafhead" }, h("button", { class: "round", "aria-label": "Back", onclick: () => closeSheet() }, icon("back")), h("h2", {}, cap(m)), back), h("div", { class: "leafsum" }, h("div", { class: "k" }, k, h("small", {}, "kcal")), text),
    h("div", { class: "scene" }, leafEl, leafSay, leaf), h("div", { class: "side tray" }, all.map((f) => { const p = foodPic(f); return h("button", { "aria-label": `${f.name}, ${fmt(f.per.kcal)} kcal`, onclick: () => put(f, p) }, p); })), go2], { full: true });
  draw(); setTimeout(() => sheetOn && !S.leaf.length && say(leafSay, "What's on the leaf?"), 450);
}

// ---------- profile ----------
const vProfile = h("section", { class: "view", id: "view-profile", "aria-label": "Profile" });
function drawProfile() {
  const link = (label, page, extra) => { const k = [h("span", {}, label, extra ? h("span", { class: "sm soft", style: "display:block;font-weight:500" }, extra) : null), icon("chev")]; return PREVIEW ? h("button", { onclick: () => studio(page, label) }, k) : h("a", { href: page === "classic" ? "classic/" : `studio/?open=${page}` }, k); };
  const snd = h("button", { role: "switch", "aria-checked": String(store.kv.get("sound", true)), onclick: () => { const v = !store.kv.get("sound", true); store.kv.set("sound", v); setSound(v); snd.setAttribute("aria-checked", v); if (v) { wake(); play.hello(); } } }, "Sounds", h("span", { class: "sw" }));
  const g = store.goals(), who = h("div", { class: "avatar" }), paint = () => { const n = (store.settings().name || "").trim(); who.replaceChildren(n ? n[0].toUpperCase() : icon("user")); }, name = h("input", { class: "time", id: "my-name", placeholder: "Your name", "aria-label": "Your name", maxlength: "30", value: store.settings().name || "", onchange: () => { store.setSettings({ name: name.value.trim() }); paint(); } }); paint();
  const glasses = h("b"), w = (d) => { const n = Math.max(1, Math.min(20, (store.goals().water || 8) + d)); store.kv.set("goals", { ...store.goals(), water: n }); glasses.textContent = n; if (d) play.water(Math.min(10, n)); }; glasses.textContent = g.water || 8;
  vProfile.replaceChildren(h("div", { class: "dark" }, header({ title: "Profile", sub: "Your goal and settings" }), h("div", { class: "me" }, who, h("div", {}, h("div", { class: "bigline" }, h("span", { class: "big" }, fmt(g.kcal)), h("span", { class: "unit" }, "kcal a day")), h("div", { class: "sm dim" }, `${fmt(g.p)} g protein, ${fmt(g.c)} g carbs, ${fmt(g.f)} g fat`)))),
    h("div", { class: "paper" }, h("div", { class: "nub" }), h("button", { class: "go-btn", onclick: () => openSetup(ui) }, "Change my goal"),
      h("div", { class: "box menu" }, h("label", { class: "row" }, h("span", { class: "b" }, "Name"), name), h("div", { class: "row" }, h("span", { class: "b" }, "Glasses of water"), h("span", { class: "stepper inl" }, h("button", { class: "round", "aria-label": "Fewer glasses", onclick: () => w(-1) }, icon("minus")), glasses, h("button", { class: "round", "aria-label": "More glasses", onclick: () => w(1) }, icon("plus")))), snd),
      h("div", { class: "box menu" }, link("AI keys and backup", "settings", PREVIEW ? null : hasKey() ? "Scanning is ready" : "Scanning food needs a key"), link("Protein, carbs and fat by hand", "goals"), link("Ask Fuel", ""), PREVIEW ? null : h("a", { href: "plate.html" }, "Plate, the older design", icon("chev")), link("FuelTrack classic", "classic")), PREVIEW ? h("p", { class: "sm soft" }, "This preview uses a sample diary and an example scan. Your real diary is not in it, and nothing you do here changes it.") : null));
}

// ---------- tabs ----------
const smallTiffin = () => { const el = h("div", { class: "smallt", "aria-hidden": "true" }), T = new Tiffin(el); el.removeAttribute("aria-label"); const t = sum(), g = store.goals(); T.fills(t.p / g.p, t.c / g.c, t.f / g.f, true); return el; };
const ui = { h, icon, fmt, today, S, RM, PREVIEW, MEALS, header, closeB, pic, getFood, entryPic, qtyText, lines, hidden, landed, dayWord, mealNow, addTime, openFood, openEntry, remove, water, openMove, exerciseRows, ruler, openSheet, closeSheet, openLayer, closeLayer, closeLayers, toast, say, share: sendOut, smallTiffin, busy: () => sheetOn, go: (id) => go(id),
  tab: (id) => go(id), search: () => openSearch(), scan: () => openScan(ui), dome: () => home.dome(),
  /** another day on Home */ day: (d) => { S.day = d; S.meal = null; render(); home.centre(true); },
  /** open Home on a day */ home: (d) => { S.day = d; S.meal = null; if (S.tab !== "today") go("today", true); else { home.el.scrollTo({ top: 0 }); render(); home.centre(true); } } };
const home = makeHome(ui), prog = makeProgress(ui), move = makeActivity(ui);
const VIEWS = { today: home.el, add: vAdd, progress: prog.el, activity: move.el, profile: vProfile };
const TABS = [["today", "Home", "home"], ["progress", "Progress", "chart"], null, ["activity", "Activity", "run"], ["profile", "Profile", "user"]];
const plusB = h("button", { class: "plus", "aria-label": "Add food or exercise", onclick: () => openAdd() }, h("i", {}, icon("plus")));
const tabs = h("nav", { class: "tabs", "aria-label": "Main" }, TABS.map((t, i) => t ? h("button", { "data-t": t[0], onclick: () => { if (S.tab !== t[0]) { play.pick(i); if (t[0] === "progress") prog.enter(); } go(t[0]); } }, icon(t[2]), t[1]) : plusB));
/** `keep` leaves the chosen day; the Home tab itself always goes to today */
function go(id, keep) {
  const from = S.tab, v = VIEWS[id]; S.tab = id; if (!keep && id !== "add" && !(id === "today" && from === "add")) S.day = today();
  for (const [k, x] of Object.entries(VIEWS)) x.classList.toggle("on", k === id); for (const b of tabs.children) if (b.dataset.t) b.setAttribute("aria-current", b.dataset.t === id ? "page" : "false");
  if (from === id) v.scrollTo({ top: 0, behavior: RM ? "auto" : "smooth" }); else v.scrollTop = 0;
  if (id === "profile") drawProfile(); if (id === "add") drawHits(); if (id !== "add") S.meal = null; render(); if (id === "today") home.centre();
}

app.append(home.el, vAdd, prog.el, move.el, vProfile, tabs, veil, sheet, toastEl);
const leafT = new Tiffin(leafEl); leafEl.removeAttribute("aria-label"); leafEl.setAttribute("aria-hidden", "true");
for (const t of ["pointerdown", "pointerup", "keydown", "click"]) addEventListener(t, wake, { capture: true, passive: true });
addEventListener("resize", () => home.centre());

async function boot() {
  try { sessionStorage.setItem("home", "./"); } catch {} // where Studio's back button goes
  await store.init();
  if (PREVIEW || Q.has("demo")) await seedDemo(store, { reset: Q.get("demo") === "reset", today: today(), plateFood, newLine: ({ food, qty, time }, date) => { const d = new Date(`${date}T${time}`); return { ...line(food, qty, mealFor(d), d.getTime()), date }; } });
  else { await migrateFromClassic().catch(() => 0); await migrateExtrasFromClassic().catch(() => 0); }
  setSound(store.kv.get("sound", true)); await Promise.race([document.fonts?.load("500 16px Urbanist"), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}); render(true); go("today"); // numbers are measured, so the font comes first
  if (Q.has("setup") || (!PREVIEW && !Q.has("demo") && !store.allEntries().length && !life.profile() && !store.kv.get("goals") && !store.kv.get("setupSeen"))) openSetup(ui, { first: true });
  let queued = 0; const later = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; render(); }); };
  on("entries", later); on("kv", later);
  let day = today(); const fresh = () => { if (document.hidden) return; if (day !== today()) { if (S.day === day) S.day = today(); day = today(); S.meal = null; } later(); };
  document.addEventListener("visibilitychange", fresh); setInterval(fresh, 60000);
}
boot();
