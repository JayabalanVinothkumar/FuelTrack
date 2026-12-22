// Meal-level actions: copy from yesterday, saved meals (save / add / delete), clear a meal.
import { h, toast } from "./dom.js";
import { openSheet } from "./sheet.js";
import * as store from "../core/store.js";
import { MEALS, mealFor, addDays, r0, today, uid } from "../core/util.js";
import { savedMeals, saveMeal, deleteSavedMeal } from "../core/life.js";
import { logToThread, leftLine, names, kcalOf } from "./log.js";
import { mealSeg } from "./food.js";

const clone = (e, date, meal) => ({ id: "e" + uid(), date, ts: Date.now(), meal: meal || e.meal, name: e.name, foodId: e.foodId || null, amount: e.amount || 0, unit: e.unit || "g",
  kcal: e.kcal, p: e.p, c: e.c, f: e.f, dish: e.dish, source: "copy" });

export function copyMeal(fromDate, toDate, meal) {
  const src = store.entries(fromDate).filter((e) => !meal || e.meal === meal);
  if (!src.length) return toast(`Nothing logged ${meal ? "for " + meal.toLowerCase() + " " : ""}that day`), 0;
  logToThread(toDate, { userText: `＋ ${meal || "Everything"} from ${fromDate === addDays(toDate, -1) ? "yesterday" : fromDate}`, entries: src.map((e) => clone(e, toDate, meal)),
    reply: (s) => `Copied ${names(s)} — ${kcalOf(s)} kcal. ${leftLine(toDate)}` });
  return src.length;
}

/** The ⋯ menu for one meal of a day. */
export function openMealMenu(date, meal) {
  const items = store.entries(date).filter((e) => e.meal === meal);
  openSheet((body, sheet) => {
    const row = (t, d, fn, cls = "") => h("button", { class: "row " + cls, onclick: () => { sheet.close(); setTimeout(fn, 260); } }, h("div", { class: "grow" }, h("div", { class: "t" }, t), d ? h("div", { class: "d" }, d) : null), h("span", { class: "chev" }, "›"));
    const y = store.entries(addDays(date, -1)).filter((e) => e.meal === meal);
    body.append(h("h2", {}, meal), h("p", { class: "muted" }, items.length ? `${items.length} ${items.length === 1 ? "item" : "items"} · ${kcalOf(items)} kcal` : "Nothing logged yet"),
      h("div", { class: "list" },
        row(`Copy ${meal.toLowerCase()} from yesterday`, y.length ? `${names(y)} · ${kcalOf(y)} kcal` : "Nothing logged yesterday", () => copyMeal(addDays(date, -1), date, meal)),
        row("Add a saved meal", `${savedMeals().length} saved`, () => openSavedMeals({ date, meal })),
        items.length ? row(`Save this ${meal.toLowerCase()} as a meal`, "Reuse it with one tap", () => openSaveMeal(date, meal)) : null,
        items.length ? row(`Clear ${meal.toLowerCase()}`, "Removes these entries", () => clearMeal(date, meal), "danger") : null));
  });
}

export function clearMeal(date, meal) {
  const items = store.entries(date).filter((e) => e.meal === meal);
  openSheet((body, sheet) => body.append(h("h2", {}, `Clear ${meal.toLowerCase()}?`), h("p", { class: "muted" }, names(items)),
    h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => sheet.close() }, "Keep"),
      h("button", { class: "btn danger", onclick: () => { items.forEach((e) => store.deleteEntry(e.id)); sheet.close(); toast(`Cleared ${meal.toLowerCase()}`); } }, "Clear"))));
}

export function openSaveMeal(date, meal) {
  const items = store.entries(date).filter((e) => e.meal === meal);
  openSheet((body, sheet) => {
    const n = h("input", { type: "text", value: `My ${meal.toLowerCase()}` });
    body.append(h("h2", {}, "Save meal"), h("p", { class: "muted" }, `${names(items)} · ${kcalOf(items)} kcal`), h("div", { class: "list" }, h("label", { class: "row field" }, h("div", { class: "grow" }, h("div", { class: "d" }, "Name"), n))),
      h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => sheet.close() }, "Cancel"), h("button", { class: "btn primary", onclick: () => { saveMeal(n.value.trim(), items); sheet.close(); toast("Meal saved ⭐"); } }, "Save")));
  });
}

export function openSavedMeals({ date = today(), meal = mealFor() } = {}) {
  openSheet((body, sheet) => {
    const list = h("div", { class: "list" });
    const draw = () => {
      const all = savedMeals();
      list.replaceChildren(...(all.length ? all.map((s) => h("div", { class: "row" },
        h("button", { class: "grow", style: { textAlign: "left" }, onclick: () => {
          sheet.close();
          logToThread(date, { userText: `＋ ${s.name}`, entries: s.items.map((e) => clone(e, date, meal)), reply: (x) => `Added “${s.name}” to ${meal.toLowerCase()}: ${names(x)} — ${kcalOf(x)} kcal. ${leftLine(date)}` });
        } }, h("div", { class: "t" }, s.name), h("div", { class: "d" }, `${s.items.length} ${s.items.length === 1 ? "item" : "items"} · ${r0(s.items.reduce((a, i) => a + i.kcal, 0))} kcal`)),
        h("button", { class: "mini", "aria-label": "Delete", onclick: () => { deleteSavedMeal(s.id); draw(); } }, "✕")))
        : [h("div", { class: "empty" }, "No saved meals yet. Open a meal's menu and choose “Save as a meal”.")]));
    };
    draw();
    body.append(h("h2", {}, "Saved meals"), mealSeg(meal, (m) => (meal = m)), list);
  });
}

export { MEALS };
