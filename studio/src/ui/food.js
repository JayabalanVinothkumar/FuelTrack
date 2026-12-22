// Manual food logging: search the database (with categories + recents), pick a portion,
// quick-add raw calories, and create/edit "My foods" from a nutrition label.
import { h, toast } from "./dom.js";
import { openSheet } from "./sheet.js";
import { tile } from "./tile.js";
import { MEALS, mealFor, r0, r1, today } from "../core/util.js";
import { FOODS, searchFoods, scale, dishKey } from "../data/foods.js";
import { makeEntry, frequentFoods } from "../ai/tools.js";
import { myFoods, saveMyFood, deleteMyFood } from "../core/life.js";
import { logToThread, leftLine, names, kcalOf } from "./log.js";

const CATS = ["Recent", "South Indian", "Indian", "Meals", "Protein", "Grains", "Vegetables", "Fruit", "Dairy", "Snacks", "Drinks", "Fats & Nuts", "My Foods"];

export function mealSeg(meal, onPick) {
  const seg = h("div", { class: "seg" });
  MEALS.forEach((m) => seg.append(h("button", { class: m === meal ? "on" : "", onclick: (ev) => { [...seg.children].forEach((b) => b.classList.toggle("on", b === ev.currentTarget)); onPick(m); } }, m)));
  return seg;
}
export const field = (label, input) => h("label", { class: "row field" }, h("div", { class: "grow" }, h("div", { class: "d" }, label), input));
export const num = (value, attrs = {}) => h("input", { type: "number", inputmode: "decimal", step: "any", value: value ?? "", ...attrs });

function recentFoods() {
  const all = [...myFoods(), ...FOODS];
  const byName = new Map(all.map((f) => [f.name.toLowerCase(), f]));
  return frequentFoods(60, 30).map((x) => byName.get(x.name.toLowerCase())).filter(Boolean);
}

/** Search sheet. onPick(food) overrides the default (portion → log). */
export function openFoodSearch({ date = today(), meal = mealFor(), onPick, title = "Add food" } = {}) {
  openSheet((body, sheet) => {
    let cat = "Recent";
    const q = h("input", { type: "search", class: "search-in", placeholder: "Search 280+ foods", autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
    const chips = h("div", { class: "catchips" });
    const list = h("div", { class: "list results" });
    const draw = () => {
      chips.replaceChildren(...CATS.map((c) => h("button", { class: c === cat && !q.value.trim() ? "on" : "", onclick: () => { cat = c; q.value = ""; draw(); } }, c)));
      let foods;
      if (q.value.trim()) foods = searchFoods(q.value, myFoods(), 30).map((x) => x.food);
      else if (cat === "Recent") foods = recentFoods();
      else if (cat === "My Foods") foods = myFoods();
      else foods = FOODS.filter((f) => f.cat === cat);
      list.replaceChildren(...foods.slice(0, 60).map((f) => h("button", { class: "row", onclick: () => (onPick ? (sheet.close(), onPick(f)) : openPortion(f, { date, meal })) },
        h("div", { class: "grow" }, h("div", { class: "t" }, f.name), h("div", { class: "d" }, `${f.serving || "1 serving"} · ${r0((f.kcal * (f.servingG || 100)) / 100)} kcal`)),
        h("span", { class: "chev" }, "›"))));
      if (!foods.length) list.append(h("div", { class: "empty" }, q.value.trim() ? "No match. Try another word, or create it as one of your foods." : cat === "Recent" ? "Foods you log will show up here." : "Nothing here yet."));
    };
    q.addEventListener("input", draw);
    body.append(h("h2", {}, title), h("div", { class: "searchbar" }, q), chips, list,
      h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => openQuickAdd({ date, meal }) }, "Quick calories"), h("button", { class: "btn", onclick: () => openMyFood({ name: q.value.trim(), after: (f) => openPortion(f, { date, meal }) }) }, "New food")));
    draw();
  }, { tall: true });
}

/** Portion picker with the dish hero, serving multipliers, meal and live nutrition. */
export function openPortion(food, { date = today(), meal = mealFor() } = {}) {
  let amount = food.servingG || 100;
  openSheet((body, sheet) => {
    const inc = food.unit === "ml" ? 25 : amount >= 100 ? 25 : 10;
    const amtIn = num(r0(amount), { oninput: (e) => { amount = Math.max(0, +e.target.value || 0); upd(); } });
    const nut = h("div", { class: "nut num" });
    const upd = () => {
      const v = scale(food, amount);
      nut.replaceChildren(h("div", {}, h("b", {}, r0(v.kcal)), h("span", {}, "kcal")), h("div", { class: "p" }, h("b", {}, r0(v.p)), h("span", {}, "protein")),
        h("div", { class: "c" }, h("b", {}, r0(v.c)), h("span", {}, "carbs")), h("div", { class: "f" }, h("b", {}, r0(v.f)), h("span", {}, "fat")));
    };
    const set = (a) => { amount = Math.max(1, r0(a)); amtIn.value = amount; upd(); };
    const mult = h("div", { class: "catchips center" }, ...[0.5, 1, 1.5, 2, 3].map((k) => h("button", { onclick: () => set(k * (food.servingG || 100)) }, `${k === 0.5 ? "½" : k} × ${food.serving || "serving"}`)));
    upd();
    body.append(h("div", { class: "hero" }, tile({ dish: dishKey(food.name), name: food.name })), h("div", { class: "name-in", style: { textAlign: "center" } }, food.name),
      h("div", { class: "stepper" }, h("button", { onclick: () => set(amount - inc) }, "−"), h("div", { class: "amt" }, amtIn, h("span", {}, food.unit === "ml" ? "millilitres" : "grams")), h("button", { onclick: () => set(amount + inc) }, "+")),
      mult, nut, mealSeg(meal, (m) => (meal = m)),
      h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => openFoodSearch({ date, meal }) }, "Back"),
        h("button", { class: "btn primary", onclick: () => {
          if (!(amount > 0)) return toast("Enter an amount");
          const e = makeEntry({ name: food.name, food_id: food.id, amount, unit: food.unit }, { date, meal, source: "search" });
          sheet.close();
          logToThread(date, { userText: `＋ ${food.name}`, entries: [e], reply: (s) => `Added ${names(s)} to ${meal.toLowerCase()} — ${kcalOf(s)} kcal. ${leftLine(date)}` });
        } }, "Add")));
  });
}

/** Raw calories (and optional macros) without a food. */
export function openQuickAdd({ date = today(), meal = mealFor(), prefill = {}, onSave } = {}) {
  openSheet((body, sheet) => {
    const n = h("input", { type: "text", value: prefill.name || "", placeholder: "e.g. Office lunch" });
    const k = num(prefill.kcal ? r0(prefill.kcal) : ""), p = num(prefill.p ? r1(prefill.p) : ""), c = num(prefill.c ? r1(prefill.c) : ""), f = num(prefill.f ? r1(prefill.f) : "");
    body.append(h("h2", {}, onSave ? "Edit numbers" : "Quick calories"),
      h("p", { class: "muted" }, onSave ? "Overwrite the calories and macros, e.g. from a menu or label." : "When you know the calories but not the food. Macros are optional."),
      h("div", { class: "list" }, field("Description", n), field("Calories (kcal)", k)),
      h("div", { class: "list grid3", style: { marginTop: "8px" } }, field("Protein g", p), field("Carbs g", c), field("Fat g", f)),
      onSave ? null : mealSeg(meal, (m) => (meal = m)),
      h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => sheet.close() }, "Cancel"), h("button", { class: "btn primary", onclick: () => {
        const v = { p: +p.value || 0, c: +c.value || 0, f: +f.value || 0 };
        let kcal = +k.value || 0; if (!kcal) kcal = v.p * 4 + v.c * 4 + v.f * 9;
        if (!kcal) return toast("Enter calories");
        const name = n.value.trim() || prefill.name || "Quick add";
        sheet.close();
        if (onSave) return onSave({ name, kcal: r1(kcal), ...v });
        const e = makeEntry({ name, amount: 0, kcal, protein: v.p, carbs: v.c, fat: v.f }, { date, meal, source: "quick" });
        e.amount = 0;
        logToThread(date, { userText: `＋ ${name} · ${r0(kcal)} kcal`, entries: [e], reply: () => `Added ${r0(kcal)} kcal to ${meal.toLowerCase()}. ${leftLine(date)}` });
      } }, onSave ? "Save" : "Add")));
  });
}

/** Create or edit one of "My foods" (values per 100 g / 100 ml, like a nutrition label). */
export function openMyFood({ food = null, name = "", barcode = null, why = "", after } = {}) {
  const ex = food || { name, barcode, unit: "g", serving: "1 serving", servingG: 100 };
  openSheet((body, sheet) => {
    let unit = ex.unit || "g";
    const n = h("input", { type: "text", value: ex.name || "", placeholder: "e.g. Amma's sambar" });
    const k = num(ex.kcal), p = num(ex.p), c = num(ex.c), f = num(ex.f);
    const sl = h("input", { type: "text", value: ex.serving || "1 serving" }), sg = num(ex.servingG || 100);
    const per = () => (unit === "ml" ? "100 ml" : "100 g");
    const labels = [];
    const L = (t) => { const s = h("span", {}, t); labels.push([s, t]); return s; };
    const seg = h("div", { class: "seg" }, ...[["g", "Food (g)"], ["ml", "Drink (ml)"]].map(([u, t]) => h("button", { class: u === unit ? "on" : "", onclick: (e) => { unit = u; [...seg.children].forEach((b) => b.classList.toggle("on", b === e.currentTarget)); labels.forEach(([s, t0]) => (s.textContent = t0.replace("100 g", per()))); } }, t)));
    const fl = (label, input) => h("label", { class: "row field" }, h("div", { class: "grow" }, h("div", { class: "d" }, L(label)), input));
    body.append(h("h2", {}, food ? "Edit food" : "New food"),
      barcode || ex.barcode ? h("p", { class: "muted" }, `Barcode ${barcode || ex.barcode}. ${why || ""} Fill it in once from the label — the next scan finds it instantly.`) : h("p", { class: "muted" }, "Copy the values from the nutrition label."),
      seg, h("div", { class: "list" }, field("Name", n)),
      h("div", { class: "list grid2", style: { marginTop: "8px" } }, fl("kcal per 100 g", k), fl("Protein per 100 g", p), fl("Carbs per 100 g", c), fl("Fat per 100 g", f), field("Serving name", sl), fl("Serving size (g)", sg)),
      h("div", { class: "actions" },
        food ? h("button", { class: "btn danger", onclick: () => { deleteMyFood(food.id); sheet.close(); toast("Deleted " + food.name); } }, "Delete") : h("button", { class: "btn", onclick: () => sheet.close() }, "Cancel"),
        h("button", { class: "btn primary", onclick: () => {
          const nm = n.value.trim(); if (!nm) return toast("Give it a name");
          const saved = saveMyFood({ ...(food || {}), id: food?.id, name: nm, unit, barcode: ex.barcode || barcode || undefined, kcal: +k.value || 0, p: +p.value || 0, c: +c.value || 0, f: +f.value || 0, serving: sl.value.trim() || "1 serving", servingG: +sg.value || 100 });
          sheet.close(); toast("Saved " + nm);
          if (after) setTimeout(() => after(saved), 320);
        } }, "Save food")));
    labels.forEach(([s, t0]) => (s.textContent = t0.replace("100 g", per())));
  });
}

/** "My foods" manager list (used from Settings). */
export function openMyFoods() {
  openSheet((body) => {
    const list = myFoods();
    body.append(h("h2", {}, "My foods"), h("p", { class: "muted" }, "Your own foods and scanned products. The companion and search use them first."),
      h("div", { class: "list" }, ...(list.length ? list.map((f) => h("button", { class: "row", onclick: () => openMyFood({ food: f }) },
        h("div", { class: "grow" }, h("div", { class: "t" }, f.name), h("div", { class: "d" }, `${r0(f.kcal)} kcal / 100 ${f.unit === "ml" ? "ml" : "g"}${f.barcode ? " · barcode " + f.barcode : ""}`)), h("span", { class: "chev" }, "›")))
        : [h("div", { class: "empty" }, "Nothing yet — add foods from nutrition labels.")])),
      h("div", { class: "actions" }, h("button", { class: "btn primary wide", onclick: () => openMyFood({}) }, "＋ New food")));
  });
}
