// The ＋ menu next to the composer: every manual way to log, as one glanceable grid.
import { h, toast } from "./dom.js";
import { openSheet } from "./sheet.js";
import { mealFor, addDays } from "../core/util.js";
import * as store from "../core/store.js";
import * as life from "../core/life.js";
import { openFoodSearch, openQuickAdd } from "./food.js";
import { openSavedMeals, copyMeal } from "./meals.js";
import { openExercise, openWeight } from "./body.js";
import { logToThread } from "./log.js";
import { pressable } from "../core/spring.js";

export function openAddMenu(date, { onScan, onPhoto }) {
  openSheet((body, sheet) => {
    const go = (fn) => () => { sheet.close(); setTimeout(fn, 240); };
    const y = store.entries(addDays(date, -1));
    const tile = (emoji, t, d, fn) => { const b = h("button", { class: "atile", onclick: fn }, h("span", { class: "ae" }, emoji), h("b", {}, t), h("span", {}, d)); pressable(b, { scale: 0.95 }); return b; };
    body.append(h("h2", {}, "Add"),
      h("div", { class: "agrid" },
        tile("🔎", "Search food", "280+ foods & yours", go(() => openFoodSearch({ date }))),
        tile("📷", "Photo", "AI reads your plate", () => { onPhoto(); sheet.close(); }),
        tile("📦", "Scan barcode", "Packaged food", go(onScan)),
        tile("⚡", "Quick calories", "Just a number", go(() => openQuickAdd({ date }))),
        tile("⭐", "Saved meals", `${life.savedMeals().length} saved`, go(() => openSavedMeals({ date, meal: mealFor() }))),
        tile("📋", "Copy yesterday", y.length ? `${y.length} ${y.length === 1 ? "item" : "items"}` : "Nothing yesterday", go(() => copyMeal(addDays(date, -1), date, null))),
        tile("💧", "Glass of water", `${life.dayInfo(date).water} today`, () => {
          life.addWater(date, 1); sheet.close();
          const w = life.dayInfo(date).water, goal = store.goals().water || 8;
          logToThread(date, { userText: "💧 Glass of water", reply: w >= goal ? `That's ${w} glasses — water goal done for today! 💧` : `${w} of ${goal} glasses so far. Keep sipping.` });
        }),
        tile("🔥", "Exercise", "Adds to your budget", go(() => openExercise(date))),
        tile("⚖️", "Weight", `${life.currentWeight()} kg`, go(openWeight))));
  });
}
