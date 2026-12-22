// The day sheet (tap the calorie ring): the full picture of one day without leaving the thread —
// budget equation, macros, water, exercise, weight, streak, meals with their ⋯ menus, and notes.
import { h, icon } from "./dom.js";
import { openSheet } from "./sheet.js";
import { tile } from "./tile.js";
import * as store from "../core/store.js";
import { on } from "../core/bus.js";
import { MEALS, dayTitle, daySub, r0, r1 } from "../core/util.js";
import * as life from "../core/life.js";
import { meter } from "./charts.js";
import { drops, openExercise, openWeight, openGoals } from "./body.js";
import { openMealMenu } from "./meals.js";
import { openFoodSearch } from "./food.js";
import { openProgress } from "./progress.js";

export function openDay(date, { onSettings, onOpenEntry } = {}) {
  const offs = [];
  openSheet((body, sheet) => {
    const top = h("div"), mid = h("div");
    const water = drops(date);
    const waterNote = h("span", { class: "ps num" });
    const notes = h("textarea", { class: "notes", rows: 3, placeholder: "How did today go?", value: "" });
    notes.value = life.dayInfo(date).notes || "";
    let nt; notes.addEventListener("input", () => { clearTimeout(nt); nt = setTimeout(() => life.setNotes(date, notes.value), 300); });

    const go = (fn) => () => { sheet.close(); setTimeout(fn, 240); };
    const draw = () => {
      const en = life.energy(date), t = store.totals(date), g = store.goals(), info = life.dayInfo(date), pct = life.macroPct();
      const kTot = t.p * 4 + t.c * 4 + t.f * 9 || 1;
      top.replaceChildren(
        h("div", { class: "label" }, `${dayTitle(date)} · ${daySub(date)}`),
        h("div", { class: "dbig num" + (en.left < 0 ? " over" : "") }, r0(Math.abs(en.left)).toLocaleString(), h("small", {}, en.left < 0 ? " kcal over" : " kcal left")),
        h("div", { class: "eq num" },
          h("div", {}, h("b", {}, en.goal.toLocaleString()), h("span", {}, "goal")), h("i", {}, "−"),
          h("div", {}, h("b", {}, r0(en.food).toLocaleString()), h("span", {}, "food")), h("i", {}, "+"),
          h("div", {}, h("b", {}, r0(en.exercise).toLocaleString()), h("span", {}, "exercise")), h("i", {}, "="),
          h("div", { class: en.left < 0 ? "bad" : "ok" }, h("b", {}, r0(en.left).toLocaleString()), h("span", {}, "left"))),
        meter("Protein", t.p, g.p, "var(--protein)"), meter("Carbs", t.c, g.c, "var(--carbs)"), meter("Fat", t.f, g.f, "var(--fat)"),
        t.count ? h("p", { class: "muted split" }, `Split today ${r0((t.p * 400) / kTot)} / ${r0((t.c * 400) / kTot)} / ${r0((t.f * 900) / kTot)} % · goal ${pct.p} / ${pct.c} / ${pct.f} %`) : null,
        h("div", { class: "tiles" },
          statTile("🔥", r0(en.exercise).toLocaleString(), "kcal", info.ex.length ? `Exercise · ${info.ex.reduce((a, e) => a + e.min, 0)} min` : "Exercise", go(() => openExercise(date))),
          statTile("⚖️", r1(life.currentWeight()), "kg", "Weight", go(openWeight)),
          statTile("🏆", life.streak(), life.streak() === 1 ? "day" : "days", "Streak", go(openProgress)),
          statTile("📈", "", "", "Progress", go(openProgress))));
      waterNote.textContent = `${info.water} / ${g.water || 8} · ${r1((info.water * life.GLASS_ML) / 1000)} L`;
      water.redraw();

      const meals = MEALS.map((m) => {
        const items = store.entries(date).filter((e) => e.meal === m);
        const kc = items.reduce((a, e) => a + e.kcal, 0);
        return h("div", { class: "mealrow" },
          h("button", { class: "grow mbody", onclick: () => (items[0] ? (sheet.close(), onOpenEntry?.(items[0].id)) : go(() => openFoodSearch({ date, meal: m }))()) },
            h("div", { class: "mt" }, h("span", {}, m), h("span", { class: "num" }, items.length ? `${r0(kc).toLocaleString()} kcal` : "")),
            items.length ? h("div", { class: "thumbs" }, ...items.slice(0, 6).map((e) => tile({ dish: e.dish, name: e.name, size: 38 })), h("span", { class: "d" }, items.map((e) => e.name.replace(/\s*\(.*?\)/g, "")).join(", ")))
              : h("div", { class: "d" }, "Tap to add")),
          h("button", { class: "mini more", "aria-label": `${m} options`, onclick: go(() => openMealMenu(date, m)) }, "⋯"));
      });
      const ex = info.ex;
      mid.replaceChildren(
        h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Water"), waterNote), h("div", { class: "pcard tight" }, water)),
        h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Meals")), h("div", { class: "list" }, ...meals)),
        h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Exercise"), h("button", { class: "link", onclick: go(() => openExercise(date)) }, "＋ Add")),
          h("div", { class: "list" }, ...(ex.length ? ex.map((e) => h("div", { class: "row" }, h("div", { class: "grow" }, h("div", { class: "t" }, e.name), h("div", { class: "d" }, `${e.min} min`)),
            h("b", { class: "num" }, `${r0(e.kcal)} kcal`), h("button", { class: "mini", "aria-label": "Delete", onclick: () => life.deleteExercise(date, e.id) }, "✕")))
            : [h("div", { class: "empty" }, "No exercise logged. Tell Fuel “walked 30 min” or tap Add.")]))));
    };
    body.append(top, mid,
      h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Notes")), notes),
      h("div", { class: "actions three" },
        h("button", { class: "btn", onclick: go(openGoals) }, "Goals"),
        h("button", { class: "btn", onclick: go(openProgress) }, "Progress"),
        h("button", { class: "btn", onclick: go(() => onSettings?.()) }, icon("gear"), "Settings")));
    draw();
    let raf = 0; const redraw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
    offs.push(on("entries", ({ date: d }) => d === date && redraw()), on("kv", (k) => (k === "day:" + date || k === "goals" || k === "weights" || k === "profile") && redraw()));
  }, { tall: true, onClose: () => offs.forEach((f) => f()) });
}

function statTile(emoji, value, unit, label, onclick) {
  return h("button", { class: "stile", onclick }, h("span", { class: "se" }, emoji),
    h("div", {}, value !== "" ? h("b", { class: "num" }, String(value), h("small", {}, " " + unit)) : h("b", {}, "See trends"), h("span", {}, label)));
}
