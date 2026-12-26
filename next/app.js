// FuelTrack, the tiffin design. This file: Today, Add and the sheets. Progress, Activity, photo and setup have their own files.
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
import { makePhoto } from "./photo.js";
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
function pic(art, name, dish) {
  const el = h("span", { class: "pic" });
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
const entryPic = (e) => pic(artFor(e), displayName(e), e.dish);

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
const S = { tab: "today", meal: null, addDate: null, open: new Set(), undo: null, leaf: [], held: 0 };
const mealNow = () => mealFor(now());
const addDate = () => S.addDate || today(); // the day that Add writes to
const dayName = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "long" });
const USUAL_TIME = { Breakfast: 8.5, Lunch: 13, Snacks: 16.5, Dinner: 20 };
/** now, or for an earlier day the usual time of that meal */
const addTime = (meal) => { if (!S.addDate) return now().getTime(); const d = new Date(S.addDate + "T00:00"); d.setMinutes(USUAL_TIME[meal] * 60); return d.getTime(); };
const lines = () => store.entries(today()).filter((e) => !hidden.has(e.id));
const hidden = new Set(); // logged, but still in the air
function line(food, qty, meal, ts = addTime(meal)) {
  const per = food.per;
  return { id: "e" + uid(), date: addDate(), ts, meal, name: food.fullName, foodId: food.id, amount: food.servingG * qty, unit: food.unit, qty,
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

// ---------- Today ----------
const app = document.getElementById("app");
const plusI = () => h("i", {}, icon("plus"));
const left = h("div", { class: "huge" }), leftR = new Roll(left), leftL = h("div", { class: "b soft" }), eaten = h("div", { class: "tag" });
const heroEl = h("button", { id: "hero-t", onclick: () => { heroT.hop(); play.hello(); say(heroSay, advice()); } });
const heroSay = h("div", { class: "bubble", role: "status" });
const dateEl = h("div", { class: "sm soft" }), hiEl = h("h1", { style: "font-size:22px" });
const MAC = [["Protein", "p"], ["Carbs", "c"], ["Fat", "f"]].map(([name, k]) => { const v = h("span"), goal = h("span", { class: "sm soft" }), bar = h("i", { style: `background:var(--${k})` }); return { k, r: new Roll(v), goal, bar, el: h("div", {}, h("div", { class: "sm soft" }, name), h("div", { class: "v" }, v, goal), h("div", { class: "bar" }, bar)) }; });
const quickT = h("h2"), quickS = h("div", { class: "side" });
const mealsEl = h("div");
const waterN = h("span"), waterR = new Roll(waterN), waterG = h("small"), wave = h("div", { class: "wave", html: '<svg viewBox="0 0 400 12" preserveAspectRatio="none"><path d="M0 6Q25-3 50 6T100 6T150 6T200 6T250 6T300 6T350 6T400 6V12H0z"/></svg>' });
const moveN = h("span"), moveR = new Roll(moveN), moveL = h("div", { class: "sm" });
const vToday = h("section", { class: "view on", id: "view-today", "aria-label": "Today" },
  h("div", { class: "top" }, h("div", {}, dateEl, hiEl), h("button", { class: "round", "aria-label": "Settings and more", onclick: () => openMenu() }, icon("more"))),
  h("div", { class: "hero" }, h("div", {}, leftL, left, eaten), h("div", { style: "position:relative" }, heroEl, heroSay)),
  h("div", { class: "macros" }, MAC.map((m) => m.el)),
  h("div", { class: "quick" }, h("div", { class: "head" }, quickT, h("button", { onclick: () => { S.meal = null; go("add"); } }, "All foods")), quickS),
  h("h2", { style: "margin-bottom:6px" }, "Eaten today"), mealsEl,
  h("div", { class: "pair" },
    h("div", { class: "tile w" }, wave, h("div", { class: "b" }, "Water"), h("div", { class: "n" }, waterN, waterG), h("div", { class: "pm" }, h("button", { "aria-label": "One glass less", onclick: () => water(-1) }, icon("minus")), h("button", { "aria-label": "One glass more", onclick: () => water(1) }, icon("plus")))),
    h("div", { class: "tile m" }, h("div", { class: "b" }, "Activity"), h("div", {}, h("div", { class: "n" }, moveN, h("small", {}, "kcal")), moveL), h("button", { class: "go", onclick: () => openMove() }, "Add activity"))));

const foodCard = (f, i, getMeal, target) => {
  const p = foodPic(f);
  return h("div", { class: "food", style: `--i:${i}` },
    h("button", { class: "open", "aria-label": `${f.name}, ${fmt(f.per.kcal)} kcal. Choose the amount`, onclick: () => { play.food(f.id); openFood({ food: f, meal: getMeal() }); } }, p, h("span", { class: "nm" }, f.name), h("span", { class: "kc" }, `${fmt(f.per.kcal)} kcal`)),
    h("button", { class: "add", "aria-label": `Add ${f.name} to ${getMeal().toLowerCase()}`, onclick: () => addNow(f, getMeal(), p, target()) }, plusI()));
};

/** Save at once; the picture flies into the tiffin, and the numbers turn when it lands. */
function addNow(f, meal, fromEl, tif, qty = 1) {
  const e = line(f, qty, meal);
  hidden.add(e.id); store.addEntry(e);
  play.food(f.id);
  feed([{ pic: foodPic(f), from: fromEl.getBoundingClientRect() }], tif).then(() => { hidden.delete(e.id); landed([e], tif, f.name); });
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
function landed(es, tif, title) {
  const kcal = es.reduce((a, e) => a + e.kcal, 0);
  render();
  toast({ title, text: `${fmt(kcal)} kcal, in ${es[0].meal.toLowerCase()}${es[0].date === today() ? "" : " on " + dayName(es[0].date)}`, pic: es.length === 1 ? entryPic(es[0]) : null, undo: () => { es.forEach((e) => store.deleteEntry(e.id)); play.unfood(es[0].foodId || es[0].id); } });
  say(tif === heroT ? heroSay : tif === peekT ? peekSay : leafSay, es.length > 1 ? "A full leaf. Lovely" : pickLine(es[0]));
}
const LINES = ["Still warm. Lovely", "In the box it goes", "I saved you none", "Good choice", "More of that, please"];
let lineI = 0;
function pickLine(e) {
  if (/coffee/i.test(e.name)) return "Now I'm awake"; if (/\btea\b/i.test(e.name)) return "Tea time already?";
  return LINES[lineI++ % LINES.length];
}
function advice() {
  const g = store.goals(), t = sum(), p = Math.round(g.p - t.p), l = g.kcal + life.burned(today()) - t.kcal;
  if (!t.n) return "I'm empty. Feed me";
  if (l <= 0) return "I'm full for today";
  return p > 5 ? `${p} g of protein to go` : "Protein is done for today";
}
const says = new WeakMap();
function say(el, text) { el.textContent = text; el.classList.add("on"); clearTimeout(says.get(el)); says.set(el, setTimeout(() => el.classList.remove("on"), 2300)); }

const sum = () => lines().reduce((a, e) => ({ kcal: a.kcal + e.kcal, p: a.p + e.p, c: a.c + e.c, f: a.f + e.f, n: a.n + 1 }), { kcal: 0, p: 0, c: 0, f: 0, n: 0 });
let quickKey = "", leftOnAdd;
function render(first) {
  const g = store.goals(), t = sum(), burn = life.burned(today()), l = Math.round(g.kcal + burn - t.kcal), name = store.settings().name;
  dateEl.textContent = now().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  hiEl.textContent = name ? `Hi, ${name}` : "Today";
  leftL.textContent = l < 0 ? "Calories over" : "Calories left"; leftR.set(fmt(Math.abs(l)));
  eaten.textContent = `${fmt(t.kcal)} of ${fmt(g.kcal + burn)} eaten`;
  for (const m of MAC) { m.r.set(fmt(t[m.k])); m.goal.textContent = ` / ${fmt(g[m.k])} g`; m.bar.style.width = Math.min(100, (t[m.k] / (g[m.k] || 1)) * 100) + "%"; }
  for (const T of [heroT, peekT, leafT, move.T]) T.fills(t.p / g.p, t.c / g.c, t.f / g.f, first);
  const meal = mealNow(), key = meal + today();
  if (key !== quickKey) { quickKey = key; quickT.textContent = `Add ${meal.toLowerCase()}`; quickS.replaceChildren(...favourites(meal).map((f, i) => foodCard(f, i, mealNow, () => heroT))); }
  drawMeals();
  const w = life.dayInfo(today()).water, wg = g.water || 8;
  waterR.set(String(w)); waterG.textContent = `of ${wg} glasses`; wave.style.setProperty("--h", Math.min(1, w / wg) * 0.86);
  moveR.set(fmt(burn)); const ex = life.dayInfo(today()).ex; moveL.textContent = ex.length ? `burned in ${fmt(ex.reduce((a, e) => a + (e.min || 0), 0))} min` : "burned today";
  const al = S.addDate ? Math.round(g.kcal + life.burned(S.addDate) - store.totals(S.addDate).kcal) : l;
  leftOnAdd.textContent = al < 0 ? `${fmt(-al)} over` : `${fmt(al)} left`; dayBar.hidden = !S.addDate; if (S.addDate) dayBar.firstChild.textContent = `Adding to ${new Date(S.addDate + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`;
  drawSeg(); if (S.tab === "progress") prog.draw(); if (S.tab === "activity" || first) move.draw(first);
}
function drawMeals() {
  const all = lines();
  mealsEl.replaceChildren(...MEALS.map((m) => {
    const es = all.filter((e) => (MEALS.includes(e.meal) ? e.meal : "Snacks") === m), open = S.open.has(m) && es.length > 0;
    const names = [...new Set(es.map(displayName))];
    const items = h("div", { class: "items" + (open ? " on" : ""), id: "items-" + m }, h("div", {}, es.map((e) => h("div", { class: "item" },
      h("button", { class: "e", "aria-label": `Change ${displayName(e)}`, onclick: () => { play.food(e.foodId || e.dish); openFood({ entry: e }); } }, entryPic(e), h("span", { class: "nm" }, displayName(e) + ((e.qty || 1) !== 1 ? ` × ${qtyText(e.qty)}` : "")), h("span", { class: "sm soft" }, `${fmt(e.kcal)} kcal`)),
      h("button", { class: "x", "aria-label": `Remove ${displayName(e)}`, onclick: () => remove(e) }, icon("x"))))));
    const head = h("button", { class: "t", "aria-expanded": es.length ? String(open) : null, "aria-controls": es.length ? "items-" + m : null, onclick: () => {
      if (!es.length) { S.meal = m; return go("add"); }
      const o = !S.open.has(m); o ? S.open.add(m) : S.open.delete(m); items.classList.toggle("on", o); head.setAttribute("aria-expanded", o); play.pick(o ? 2 : 0);
    } }, h("span", { class: "b" }, m), h("span", { class: "sm soft" }, names.join(", ") || "Nothing yet"));
    return h("div", { class: "meal" }, h("div", { class: "r" }, h("span", { class: "ic" + (es.length ? " has" : "") }, es.length ? [...new Map(es.map((e) => [displayName(e), e])).values()].slice(0, 2).map(entryPic) : icon(m)), head,
      es.length ? h("span", { class: "b" }, fmt(es.reduce((a, e) => a + e.kcal, 0))) : null, h("button", { class: "round", "aria-label": `Add food to ${m.toLowerCase()}`, onclick: () => { S.meal = m; go("add"); } }, icon("plus"))), items);
  }));
}
function remove(e) {
  const copy = { ...e }; store.deleteEntry(e.id); play.unfood(e.foodId || e.dish);
  toast({ title: `${displayName(copy)} removed`, text: `${fmt(copy.kcal)} kcal back`, pic: entryPic(copy), undo: () => { store.addEntry(copy); play.food(copy.foodId || copy.dish); } });
}
function water(d, date = today()) {
  const w = life.dayInfo(date).water; if (w + d < 0) return;
  life.addWater(date, d); play.water(Math.min(10, w + d)); if (date !== today()) return; wave.classList.remove("go"); void wave.offsetWidth; wave.classList.add("go");
}

// ---------- toast ----------
const toastEl = h("div", { class: "toast", role: "status" }); let toastT = 0;
function toast({ title, text, pic: p, icon: ic = "leaf", undo }) {
  const hide = () => toastEl.classList.remove("on");
  toastEl.replaceChildren(p || h("span", { class: "em" }, icon(ic)), h("div", { class: "t" }, h("span", { class: "b" }, title), h("span", { class: "sm" }, text)), undo ? h("button", { onclick: () => { hide(); undo(); } }, "Undo") : "");
  toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(hide, 5000);
}

// ---------- Add ----------
const addMeal = () => S.meal || mealNow();
leftOnAdd = h("div", { class: "b soft" });
const dayBar = h("div", { class: "daybar", hidden: true }, h("span", { class: "b" }), h("button", { onclick: () => { S.addDate = null; play.pick(0); render(); } }, "Back to today"));
const segEl = (get, set) => { const el = h("div", { class: "seg", role: "group", "aria-label": "Meal" }, MEALS.map((m, i) => h("button", { onclick: () => { set(m); play.pick(i); draw(); } }, m))); const draw = () => [...el.children].forEach((b, i) => b.setAttribute("aria-pressed", MEALS[i] === get())); draw(); return Object.assign(el, { draw }); };
const seg = segEl(addMeal, (m) => { S.meal = m; }); const drawSeg = () => { seg.draw(); };
const find = h("input", { id: "find", type: "search", placeholder: "Search 281 foods", "aria-label": "Search foods", autocomplete: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "search", oninput: () => drawHits() });
const clear = h("button", { class: "round", style: "background:none", "aria-label": "Clear search", hidden: true, onclick: () => { find.value = ""; drawHits(); } }, icon("x"));
const peekEl = h("div", { id: "peek" }), peekSay = h("div", { class: "bubble", role: "status" });
const rack = h("div", { class: "rack" }, peekEl, peekSay, h("div", { class: "cap" }), h("div", { class: "in" }, SHELVES.map(([name, ids], s) => h("div", { class: "shelf" }, h("h3", {}, name), h("div", { class: "board" }), h("div", { class: "side" }, ids.map(getFood).filter(Boolean).map((f, i) => foodCard(f, i + s * 2, addMeal, () => peekT)))))));
const hits = h("div", { class: "hits", hidden: true });
const vAdd = h("section", { class: "view", id: "view-add", "aria-label": "Add food" },
  h("div", { class: "top" }, h("h1", {}, "Add food"), leftOnAdd), dayBar, seg,
  h("div", { class: "find" }, h("div", { class: "f" }, icon("search"), find, clear), h("button", { class: "round", "aria-label": "Photograph your meal", onclick: () => (PREVIEW ? studio("photo", "Photo of a meal") : photo.start()) }, icon("cam"))),
  h("div", { class: "side ways" }, h("button", { onclick: () => openLeaf() }, icon("leaf"), "Fill a leaf"), h("button", { onclick: () => openCalories() }, icon("num"), "Just calories"), h("button", { onclick: () => studio("scan", "Barcode scan") }, icon("bar"), "Barcode"), h("button", { onclick: () => studio("", "Ask Fuel") }, icon("chat"), "Ask Fuel")),
  rack, hits);
function drawHits() {
  const q = find.value.trim(); clear.hidden = !q; rack.hidden = !!q; hits.hidden = !q; if (!q) return;
  const found = searchFoods(q, life.myFoods(), 24).map((x) => getFood(x.food.id)).filter(Boolean);
  hits.replaceChildren(...found.map((f) => { const p = foodPic(f); return h("div", { class: "hit" }, h("button", { class: "open", onclick: () => { find.blur(); play.food(f.id); openFood({ food: f, meal: addMeal() }); } }, p, h("span", { class: "t" }, h("span", { class: "b" }, f.name), h("span", { class: "sm soft" }, `${f.portion(1)}, ${fmt(f.per.kcal)} kcal`))), h("button", { class: "round", "aria-label": `Add ${f.name}`, onclick: () => addNow(f, addMeal(), p, peekT) }, icon("plus"))); }));
  if (!found.length) hits.append(h("div", { class: "mid", style: "padding:36px 0" }, h("h2", {}, "Not on the list"), h("p", { class: "soft" }, "Ask Fuel to work it out, or type the calories yourself."), h("button", { class: "go-btn", onclick: () => openCalories(q) }, "Type the calories")));
}
/** camera, barcode and chat live in Studio */
function studio(page, name) {
  play.pick(1);
  if (PREVIEW) return toast({ title: name, text: "Works in the real app, not in this preview" });
  location.href = "studio/" + (page ? "?open=" + page : "");
}

// ---------- sheets ----------
const veil = h("div", { class: "veil", onclick: () => closeSheet() }), sheet = h("div", { class: "sheet", role: "dialog", "aria-modal": "true", tabindex: "-1" });
let sheetH = 0, backTo = null, onClose = null, sheetOn = false;
const slide = new Spring(1, (v) => { sheet.style.transform = `translateY(${Math.max(-0.02, v) * 100}%)`; }, { time: 0.42, bounce: 0.14 });
const behind = () => [vToday, vAdd, prog.el, move.el, tabs];
function openSheet(label, nodes, { full = false, closed = null, cls = "" } = {}) {
  if (!sheetOn) backTo = document.activeElement;
  sheetOn = true; onClose = closed; sheet.className = "sheet on" + (full ? " full " + cls : ""); sheet.setAttribute("aria-label", label);
  sheet.replaceChildren(...(full ? [] : [grab()]), ...nodes.filter(Boolean)); sheet.scrollTop = 0; veil.classList.add("on");
  behind().forEach((v) => { v.inert = true; }); slide.to(0); sheet.focus({ preventScroll: true });
}
function fillSheet(label, nodes) { sheet.setAttribute("aria-label", label); sheet.replaceChildren(grab(), ...nodes.filter(Boolean)); }
function closeSheet(quiet) {
  if (!sheetOn) return; sheetOn = false; if (!quiet) play.close(); onClose?.(); onClose = null;
  sheet.classList.remove("on"); veil.classList.remove("on"); slide.to(1.02); behind().forEach((v) => { v.inert = false; }); backTo?.isConnected && backTo.focus({ preventScroll: true });
}
function grab() {
  const el = h("div", { class: "grab" }); let y0 = null, lastY = 0, lastT = 0, speed = 0;
  el.addEventListener("pointerdown", (e) => { y0 = lastY = e.clientY; lastT = e.timeStamp; speed = 0; sheetH = sheet.offsetHeight; el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", (e) => { if (y0 == null) return; const d = e.clientY - y0; if (e.timeStamp > lastT) speed = (e.clientY - lastY) / (e.timeStamp - lastT); lastY = e.clientY; lastT = e.timeStamp; slide.jump(d > 0 ? d / sheetH : 0); });
  const up = () => { if (y0 == null) return; y0 = null; if (slide.v > 0.33 || (speed > 0.5 && slide.v > 0.03)) closeSheet(); else slide.to(0); };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); return el;
}
addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });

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
    const [hh, mm] = (time.value || "12:00").split(":").map(Number), d = new Date((entry ? entry.date : addDate()) + "T00:00"); d.setHours(hh, mm, 0, 0);
    if (entry) {
      const before = { ...entry };
      store.updateEntry(entry.id, { qty, ts: d.getTime(), meal: m, amount: entry.amount ? (entry.amount / q0) * qty : entry.amount, kcal: r1(per.kcal * qty), p: r1(per.p * qty), c: r1(per.c * qty), f: r1(per.f * qty) });
      closeSheet(true); play.food(id); return toast({ title: `${name} changed`, text: `${fmt(per.kcal * qty)} kcal in ${m.toLowerCase()}`, pic: makePic(), undo: () => store.updateEntry(before.id, before) });
    }
    const e = line(food, qty, m, d.getTime()), from = [...stage.children].map((o) => o.firstChild.getBoundingClientRect());
    hidden.add(e.id); store.addEntry(e); closeSheet(true); play.food(id);
    const T = S.tab === "add" ? peekT : heroT; app.querySelector(".view.on").scrollTo({ top: 0 }); if (S.tab === "add" && rack.hidden) { find.value = ""; drawHits(); }
    feed(from.map((r) => ({ pic: makePic(), from: r })), T).then(() => { hidden.delete(e.id); landed([e], T, name + (qty !== 1 ? ` × ${qtyText(qty)}` : "")); });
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
    store.addEntry(e); closeSheet(true); play.done(); peekT.hop(); landed([e], S.tab === "add" ? peekT : heroT, title);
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
function openMove(on = today()) {
  play.open(); let a = ACTS[0], min = 30; const k = h("span"), kR = new Roll(k), text = h("p", { class: "soft" }), kcal = () => life.exerciseKcal(a.met, min);
  const b = h("button", { class: "go-btn", onclick: () => { const date = on, n = kcal(), ex = life.addExercise(date, { name: a.name, min, kcal: n }); closeSheet(true); play.done(); heroT.hop(); toast({ title: `${a.label}, ${min} min`, text: `${fmt(n)} kcal burned`, icon: "run", undo: () => life.deleteExercise(date, ex.id) }); } });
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
    await feed(items, leafT); es.forEach((e) => hidden.delete(e.id)); play.done(); landed(es, leafT, title);
    setTimeout(() => { closeSheet(true); S.open.add(m); S.addDate ? go("progress") : go("today"); }, RM ? 300 : 1100);
  }
  const all = SHELVES.flatMap((s) => s[1]).map(getFood).filter(Boolean);
  openSheet("Fill a leaf", [h("div", { class: "leafhead" }, h("button", { class: "round", "aria-label": "Back", onclick: () => closeSheet() }, icon("back")), h("h2", {}, cap(m)), back), h("div", { class: "leafsum" }, h("div", { class: "k" }, k, h("small", {}, "kcal")), text),
    h("div", { class: "scene" }, leafEl, leafSay, leaf), h("div", { class: "side tray" }, all.map((f) => { const p = foodPic(f); return h("button", { "aria-label": `${f.name}, ${fmt(f.per.kcal)} kcal`, onclick: () => put(f, p) }, p); })), go2], { full: true });
  draw(); setTimeout(() => sheetOn && !S.leaf.length && say(leafSay, "What's on the leaf?"), 450);
}

// ---------- menu ----------
function openMenu() {
  play.open(); const link = (label, page) => PREVIEW ? h("button", { onclick: () => { closeSheet(true); studio(page, label); } }, label, icon("chev")) : h("a", { href: page === "classic" ? "classic/" : `studio/?open=${page}` }, label, icon("chev"));
  const snd = h("button", { role: "switch", "aria-checked": String(store.kv.get("sound", true)), onclick: () => { const v = !store.kv.get("sound", true); store.kv.set("sound", v); setSound(v); snd.setAttribute("aria-checked", v); if (v) { wake(); play.hello(); } } }, "Sounds", h("span", { class: "sw" }));
  const g = store.goals(), name = h("input", { class: "time", id: "my-name", placeholder: "Your name", "aria-label": "Your name", maxlength: "30", value: store.settings().name || "", onchange: () => store.setSettings({ name: name.value.trim() }) });
  const glasses = h("b"), w = (d) => { const n = Math.max(1, Math.min(20, (store.goals().water || 8) + d)); store.kv.set("goals", { ...store.goals(), water: n }); glasses.textContent = n; if (d) play.water(Math.min(10, n)); }; glasses.textContent = g.water || 8;
  openSheet("Settings", [h("div", { class: "face" }, smallTiffin(), h("div", {}, h("h2", {}, store.settings().name || "Settings"), h("p", { class: "soft" }, `${fmt(g.kcal)} kcal a day`))),
    h("button", { class: "goalcard", onclick: () => openSetup(ui) }, h("span", {}, h("span", { class: "k", style: "display:block" }, fmt(g.kcal)), h("span", { class: "sm b" }, `kcal a day: ${fmt(g.p)} g protein, ${fmt(g.c)} g carbs, ${fmt(g.f)} g fat`)), h("span", { class: "sm b pillb" }, "Change")),
    h("div", { class: "box menu", style: "padding-block:2px" }, h("label", { class: "row", style: "min-height:56px;border-bottom:1px solid var(--line)" }, h("span", { class: "b" }, "Name"), name), h("div", { class: "row", style: "min-height:56px;border-bottom:1px solid var(--line)" }, h("span", { class: "b" }, "Glasses of water"), h("span", { class: "stepper inl" }, h("button", { class: "round", "aria-label": "Fewer glasses", onclick: () => w(-1) }, icon("minus")), glasses, h("button", { class: "round", "aria-label": "More glasses", onclick: () => w(1) }, icon("plus")))), snd),
    h("div", { class: "box menu", style: "padding-block:2px" }, link("Protein, carbs and fat by hand", "goals"), link("AI keys and backup", "settings"), PREVIEW ? null : h("a", { href: "plate.html" }, "Old design", icon("chev")), link("FuelTrack classic", "classic")), PREVIEW ? h("p", { class: "sm soft" }, "This preview uses a sample diary. Your real diary is not in it, and nothing you do here changes it.") : null]);
}

// ---------- tabs ----------
const smallTiffin = () => { const el = h("div", { class: "smallt", "aria-hidden": "true" }), T = new Tiffin(el); el.removeAttribute("aria-label"); const t = sum(), g = store.goals(); T.fills(t.p / g.p, t.c / g.c, t.f / g.f, true); return el; };
const ui = { h, icon, fmt, today, addDate, entryPic, qtyText, openFood, remove, water, openMove, exerciseRows, ruler, openSheet, fillSheet, closeSheet, toast, say, smallTiffin, busy: () => sheetOn, go: (id) => go(id),
  addTo: (date) => { S.meal = null; S.addDate = date === today() ? null : date; go("add"); render(); } };
const prog = makeProgress(ui), move = makeActivity(ui), photo = makePhoto(ui);
const TABS = [["today", "Today", "home", vToday], ["add", "Add", "plus", vAdd], ["progress", "Progress", "chart", prog.el], ["activity", "Activity", "run", move.el]];
const tabs = h("nav", { class: "tabs", role: "tablist", "aria-label": "Main" }, h("i"), TABS.map(([id, label, ic], i) => h("button", { role: "tab", "aria-selected": String(!i), onclick: () => { S.meal = null; if (S.addDate) { S.addDate = null; render(); } if (S.tab !== id) { play.pick(i); if (id === "progress") prog.enter(); } go(id); } }, icon(ic), label)));
function go(id) {
  const from = S.tab, i = TABS.findIndex((t) => t[0] === id); S.tab = id;
  TABS.forEach(([t, , , v], j) => { v.classList.toggle("on", t === id); tabs.children[j + 1].setAttribute("aria-selected", t === id); }); tabs.style.setProperty("--at", i);
  if (from === id) return TABS[i][3].scrollTo({ top: 0, behavior: RM ? "auto" : "smooth" });
  TABS[i][3].scrollTop = 0;
  if (id === "add") { drawSeg(); find.value = ""; drawHits(); rack.classList.remove("drop"); void rack.offsetWidth; rack.classList.add("drop"); boards(); setTimeout(() => S.tab === "add" && peekT.glance(-5, 5, 900), 500); }
  if (id !== "add") S.addDate = null;
  if (id === "progress") prog.draw(); if (id === "activity") move.draw();
}
/** each shelf board sits under its dishes, whatever the phone's width */
const boards = () => rack.querySelectorAll(".shelf").forEach((s) => { const p = s.querySelector(".pic"); if (p.offsetHeight) s.style.setProperty("--board", s.querySelector(".side").offsetTop + p.offsetTop + p.offsetHeight - 3 + "px"); });

app.append(vToday, vAdd, prog.el, move.el, ...photo.inputs, h("div", { class: "under" }), tabs, veil, sheet, toastEl);
const heroT = new Tiffin(heroEl, "Your tiffin box. Tap for a hint"), peekT = new Tiffin(peekEl), leafT = new Tiffin(leafEl);
[peekEl, leafEl].forEach((e) => { e.removeAttribute("aria-label"); e.setAttribute("aria-hidden", "true"); });
for (const t of ["pointerdown", "pointerup", "keydown", "click"]) addEventListener(t, wake, { capture: true, passive: true });
addEventListener("resize", boards);

async function boot() {
  try { sessionStorage.setItem("home", "./"); } catch {} // where Studio's back button goes
  await store.init();
  if (PREVIEW || Q.has("demo")) await seedDemo(store, { reset: Q.get("demo") === "reset", today: today(), plateFood, newLine: ({ food, qty, time }, date) => { const d = new Date(`${date}T${time}`); return { ...line(food, qty, mealFor(d), d.getTime()), date }; } });
  else { await migrateFromClassic().catch(() => 0); await migrateExtrasFromClassic().catch(() => 0); }
  setSound(store.kv.get("sound", true)); render(true); if (!PREVIEW) photo.ready().catch(() => {});
  if (Q.has("setup") || (!PREVIEW && !Q.has("demo") && !store.allEntries().length && !life.profile() && !store.kv.get("goals") && !store.kv.get("setupSeen"))) openSetup(ui, { first: true });
  let queued = 0; const later = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; render(); }); };
  on("entries", later); on("kv", later);
  let day = today(); const fresh = () => { if (document.hidden) return; if (day !== today()) { day = today(); S.open.clear(); S.meal = null; } later(); };
  document.addEventListener("visibilitychange", fresh); setInterval(fresh, 60000);
}
boot();
