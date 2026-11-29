// Entry editor sheet: big hero image, name, amount stepper, meal, macros, swap/regenerate/delete.
import { h, icon, toast } from "./dom.js";
import { openSheet } from "./sheet.js";
import { tile } from "./tile.js";
import * as store from "../core/store.js";
import { MEALS, r0, r1 } from "../core/util.js";
import { searchFoods, scale, dishKey } from "../data/foods.js";
import { customFoods } from "../ai/tools.js";
import { regenerate } from "../ai/images.js";

export function openEditor(id, fromTile) {
  const e0 = store.entry(id); if (!e0) return;
  const per = e0.amount ? { kcal: e0.kcal / e0.amount, p: e0.p / e0.amount, c: e0.c / e0.amount, f: e0.f / e0.amount } : null;
  let amount = e0.amount || 100, meal = e0.meal, name = e0.name;

  openSheet((body, sheet) => {
    const hero = tile({ dish: e0.dish, name: e0.name });
    const nameIn = h("input", { class: "name-in", value: name, "aria-label": "Name", oninput: (ev) => (name = ev.target.value) });
    const amtIn = h("input", { type: "number", inputmode: "decimal", value: r0(amount), oninput: (ev) => { amount = Math.max(0, +ev.target.value || 0); upd(); } });
    const step = (d) => { amount = Math.max(e0.unit === "ml" ? 25 : 5, r0(amount + d)); amtIn.value = amount; upd(); };
    const inc = e0.unit === "ml" ? 25 : amount >= 100 ? 25 : 10;
    const nut = h("div", { class: "nut num" });
    const upd = () => {
      const v = per ? { kcal: per.kcal * amount, p: per.p * amount, c: per.c * amount, f: per.f * amount } : e0;
      nut.replaceChildren(
        h("div", {}, h("b", {}, r0(v.kcal)), h("span", {}, "kcal")), h("div", { class: "p" }, h("b", {}, r0(v.p)), h("span", {}, "protein")),
        h("div", { class: "c" }, h("b", {}, r0(v.c)), h("span", {}, "carbs")), h("div", { class: "f" }, h("b", {}, r0(v.f)), h("span", {}, "fat")));
    };
    const seg = h("div", { class: "seg" }, ...MEALS.map((m) => h("button", { class: m === meal ? "on" : "", onclick: (ev) => { meal = m; [...seg.children].forEach((b) => b.classList.toggle("on", b === ev.currentTarget)); } }, m)));
    upd();
    body.append(
      h("div", { class: "hero" }, hero), nameIn,
      per ? h("div", { class: "stepper" }, h("button", { onclick: () => step(-inc), "aria-label": "Less" }, "−"),
        h("div", { class: "amt" }, amtIn, h("span", {}, e0.unit === "ml" ? "millilitres" : "grams")),
        h("button", { onclick: () => step(inc), "aria-label": "More" }, "+")) : null,
      nut, seg,
      h("div", { class: "actions" },
        h("button", { class: "btn", onclick: () => swap(body, sheet) }, "Swap food"),
        h("button", { class: "btn", onclick: () => { regenerate(store.entry(id).dish, store.entry(id).name); toast("Re-shooting this dish…"); } }, icon("sparkle"), "New photo"),
        h("button", { class: "btn danger", onclick: () => { store.deleteEntry(id); sheet.close(); toast("Removed " + e0.name); } }, icon("trash"), "Delete"),
        h("button", { class: "btn primary", onclick: () => { save(); sheet.close(); } }, "Done")));
  }, { heroFrom: fromTile });

  function save() {
    const patch = { meal, name: name.trim() || e0.name };
    if (patch.name !== e0.name) patch.dish = dishKey(patch.name);
    if (per && amount && amount !== e0.amount) Object.assign(patch, { amount, kcal: r1(per.kcal * amount), p: r1(per.p * amount), c: r1(per.c * amount), f: r1(per.f * amount) });
    store.updateEntry(id, patch);
  }

  function swap(body, sheet) {
    const q = h("input", { type: "text", placeholder: "Search foods", value: e0.name.replace(/\(.*?\)/g, "").trim(), autocomplete: "off" });
    const list = h("div", { class: "list" });
    const draw = () => list.replaceChildren(...searchFoods(q.value, customFoods(), 8).map(({ food: f }) =>
      h("button", { class: "row", style: { width: "100%", textAlign: "left" }, onclick: () => {
        const amt = e0.amount || f.servingG; const n = scale(f, amt);
        store.updateEntry(id, { name: f.name, foodId: f.id, unit: f.unit, amount: amt, kcal: r1(n.kcal), p: r1(n.p), c: r1(n.c), f: r1(n.f), dish: dishKey(f.name) });
        sheet.close(); toast("Changed to " + f.name);
      } }, h("div", { class: "grow" }, h("div", { class: "t" }, f.name), h("div", { class: "d" }, `${f.serving} · ${r0(f.kcal * f.servingG / 100)} kcal`)))));
    q.addEventListener("input", draw);
    body.replaceChildren(h("h2", {}, "Swap for…"), h("div", { class: "list", style: { marginBottom: "10px" } }, h("div", { class: "row" }, q)), list);
    draw(); q.focus();
  }
}
