// Meal detail: a scanned meal with its ingredients. Nothing is logged until "Add to today"; the same page opens a scanned meal again later.
import * as store from "../studio/src/core/store.js";
import * as life from "../studio/src/core/life.js";
import { dishKey, searchFoods } from "../studio/src/data/foods.js";
import { uid, r1 } from "../studio/src/core/util.js";
import { MACROS, hhmm } from "./home.js";
import { Roll, toss } from "./motion.js";
import { play } from "./sound.js";

/** Studio can change a meal's amount without knowing its ingredients; then the ingredients no longer add up. */
export const intact = (e) => Array.isArray(e.items) && e.items.length > 0 && Math.abs(e.items.reduce((a, x) => a + x.kcal, 0) * (e.qty || 1) - e.kcal) < 2;

export function openMeal(ui, { title, items, photo, sure, code, entry }) {
  const { h, icon, fmt, S } = ui, date = entry ? entry.date : S.day; let qty = entry?.qty || 1, list = items.map((x) => ({ ...x })), meal = entry?.meal || ui.mealNow();
  const ts = entry ? entry.ts : ui.addTime(meal), k = h("span"), kR = new Roll(k), count = h("span", { class: "count" }), rows = h("div"), q = h("b", { "aria-live": "polite" });
  const name = h("input", { class: "title", "aria-label": "Name of the meal", maxlength: "60", value: title }), pick = h("select", { "aria-label": "Meal", onchange: () => { meal = pick.value; play.pick(ui.MEALS.indexOf(meal)); } }, ui.MEALS.map((m) => h("option", { selected: m === meal }, m)));
  const img = h("div", { class: "framed" }, photo ? h("img", { src: photo, alt: "" }) : ui.pic(null, title), h("span", { class: "pill" }, k, " kcal"));
  const mac = MACROS.map(([n, key]) => { const v = h("b"), bar = h("i", { style: `background:var(--${key})` }); return { key, v, bar, el: h("div", { class: "card mline" }, h("div", { class: "row" }, h("span", { class: "soft sm" }, n), v), h("div", { class: "track" }, bar)) }; });
  const goL = h("span"), goR = h("span", { class: "sm" }), go = h("button", { class: "go-btn split", onclick: commit }, goL, goR);
  const less = h("button", { class: "round", "aria-label": "Fewer servings", onclick: () => serve(-0.5) }, icon("minus")), serve = (d) => { qty = Math.max(0.5, Math.min(20, qty + d)); play.step(qty * 2); draw(); };
  const total = () => list.reduce((a, x) => { for (const y of ["kcal", "p", "c", "f"]) a[y] += x[y] * qty; return a; }, { kcal: 0, p: 0, c: 0, f: 0 });
  const el = h("div", { class: "layer meal", role: "dialog", "aria-label": "Meal detail" },
    ui.header({ left: h("button", { class: "round", "aria-label": "Back", onclick: () => ui.closeLayer(el) }, icon("back")), title: "Meal detail", sub: [entry ? "Logged: " : "Scanned: ", h("b", {}, hhmm(ts))], right: h("button", { class: "round", "aria-label": "Share", onclick: () => { const t = total(); ui.share(`${name.value}: ${fmt(t.kcal)} kcal, ${fmt(t.p)} g protein, ${fmt(t.c)} g carbs, ${fmt(t.f)} g fat`); } }, icon("share")) }),
    h("div", { class: "paper scroll" }, h("div", { class: "row sm" }, h("label", { class: "soft" }, "Meal: ", pick), sure ? h("span", { class: "soft" }, "AI match: ", h("i", { class: "led" + (sure < 60 ? " low" : "") }), h("b", {}, `${sure}%`)) : null), name,
      h("div", { class: "hatch summary" }, img, h("div", { class: "stack" }, mac.map((m) => m.el))),
      h("div", { class: "row ing" }, h("h3", {}, "Ingredients ", count), h("button", { class: "round", "aria-label": "Add an ingredient", onclick: addOne }, icon("plus"))), rows,
      entry ? h("button", { class: "quiet", onclick: () => { ui.closeLayer(el); ui.remove(entry); } }, "Remove this meal") : null,
      h("div", { class: "foot" }, h("div", { class: "servings row" }, h("span", { class: "b" }, "Servings"), h("span", { class: "stepper" }, less, q, h("button", { class: "round", "aria-label": "More servings", onclick: () => serve(0.5) }, icon("plus")))),
        go)));
  function draw() {
    const t = total(), g = store.goals(); kR.set(fmt(t.kcal)); q.textContent = ui.qtyText(qty); less.disabled = qty <= 0.5; count.textContent = `${list.length} ${list.length === 1 ? "item" : "items"}`;
    for (const m of mac) { m.v.textContent = `${fmt(t[m.key])} g`; m.bar.style.width = Math.min(100, (t[m.key] / (g[m.key] || 1)) * 100) + "%"; }
    rows.replaceChildren(...list.map((x, i) => h("button", { class: "row line ingr", style: `--i:${i}`, onclick: () => change(x) }, h("span", {}, h("span", { class: "b" }, x.name), h("span", { class: "sm soft", style: "display:block" }, x.portion ? `${x.portion}, ${fmt(x.amount)} ${x.unit}` : `${fmt(x.amount)} ${x.unit}`)), x.check ? h("span", { class: "check" }, "Check amount") : null, h("span", { class: "b kc" }, `${fmt(x.kcal)} kcal`))));
    const others = store.totals(date).kcal - (entry ? entry.kcal : 0), left = Math.round(store.goals().kcal + life.burned(date) - others - t.kcal);
    goL.textContent = entry ? "Save" : `Add to ${ui.dayWord(date)}`; goR.textContent = left < 0 ? `${fmt(-left)} kcal over` : `Leaves ${fmt(left)} kcal`; go.disabled = !list.length;
  }
  function change(x) {
    play.open(); const was = { ...x }, n = h("input", { class: "title", style: "text-align:center", "aria-label": "Name", maxlength: "60", value: x.name }), a = h("span"), aR = new Roll(a), info = h("p", { class: "soft" }); let amount = x.amount;
    const at = (v) => { const f = v / (was.amount || 1); return { kcal: r1(was.kcal * f), p: r1(was.p * f), c: r1(was.c * f), f: r1(was.f * f) }; };
    const r = ui.ruler({ min: 0, max: Math.max(500, Math.ceil((was.amount * 3) / 50) * 50), step: 5, value: was.amount, every: 10, label: "Amount", onchange: (v) => { if (v !== Math.round(was.amount / 5) * 5) amount = v; else amount = was.amount; aR.set(fmt(amount)); const y = at(amount); info.textContent = `${fmt(y.kcal)} kcal, ${fmt(y.p)} g protein, ${fmt(y.c)} g carbs, ${fmt(y.f)} g fat`; } });
    const drop = () => { list = list.filter((y) => y !== x); play.unfood(x.name); ui.closeSheet(true); draw(); };
    ui.openSheet(x.name, [h("div", { class: "mid" }, n, info), h("div", { class: "box mid" }, h("div", { class: "k" }, a, h("small", {}, x.unit)), r), h("div", { class: "two" }, h("button", { class: "go-btn alt", onclick: drop }, "Remove"), h("button", { class: "go-btn", onclick: () => { if (!amount) return drop(); Object.assign(x, at(amount), { amount, name: n.value.trim() || x.name, check: false }, amount !== was.amount && { portion: "" }); play.pick(3); ui.closeSheet(true); draw(); } }, "Done"))]);
  }
  function addOne() {
    play.open(); const out = h("div"), box = h("input", { type: "search", placeholder: "Search foods", "aria-label": "Search foods", autocomplete: "off", oninput: () => hits() });
    const hits = () => out.replaceChildren(...searchFoods(box.value.trim(), life.myFoods(), 12).map((y) => ui.getFood(y.food.id)).filter(Boolean).map((f) => h("button", { class: "row line", onclick: () => { list.push({ name: f.name, amount: f.servingG, unit: f.unit, portion: f.portion(1), kcal: r1(f.per.kcal), p: r1(f.per.p), c: r1(f.per.c), f: r1(f.per.f) }); play.food(f.id); ui.closeSheet(true); draw(); } }, h("span", {}, h("span", { class: "b" }, f.name), h("span", { class: "sm soft", style: "display:block" }, f.portion(1))), h("span", { class: "b" }, `${fmt(f.per.kcal)} kcal`))));
    ui.openSheet("Add an ingredient", [h("div", { class: "sheettop" }, h("h2", {}, "Add an ingredient"), ui.closeB()), h("div", { class: "find" }, h("div", { class: "f" }, icon("search"), box)), h("div", { class: "tallhits" }, out)]); box.focus({ preventScroll: true });
  }
  async function commit() {
    const t = total(), called = name.value.trim() || title, body = { name: called, meal, qty, amount: Math.round(list.reduce((a, x) => a + x.amount, 0) * qty), unit: "g", kcal: r1(t.kcal), p: r1(t.p), c: r1(t.c), f: r1(t.f), dish: dishKey(called), items: list.map(({ name, amount, unit, portion, kcal, p, c, f, check }) => ({ name, amount, unit, portion, kcal, p, c, f, check: !!check })) };
    if (entry) { const before = { ...entry }; store.updateEntry(entry.id, body); ui.closeLayer(el); play.done(); return ui.toast({ title: `${called} changed`, text: `${fmt(t.kcal)} kcal`, pic: ui.entryPic(store.entry(entry.id)), undo: () => store.updateEntry(before.id, before) }); }
    const e = { id: "e" + uid(), date, ts, foodId: null, source: "scan", ...(photo && { photo }), ...(sure && { sure }), ...(code && { code }), ...body }, from = img.getBoundingClientRect();
    ui.hidden.add(e.id); store.addEntry(e); play.food(e.dish); ui.home(date); ui.closeLayers();
    if (photo) await toss(h("img", { src: photo, alt: "", class: "flying" }), from, ui.dome(), { spin: 0, lift: 20, ms: 520 });
    ui.hidden.delete(e.id); ui.landed([e], called);
  }
  ui.openLayer(el); draw(); // on the page first, so that the digits can be measured
}
