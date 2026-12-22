// Everything about a day besides food: water, exercise, notes — plus weight history, body profile,
// saved meals, streaks and the energy maths (BMR / maintenance / daily target).
// All of it lives in the key/value store, so every change emits a "kv" bus event.
import * as store from "./store.js";
import { uid, today, addDays, r0, r1 } from "./util.js";

// ---------- day extras ----------
const dayKey = (date) => "day:" + date;
export function dayInfo(date) { return { water: 0, ex: [], notes: "", ...store.kv.get(dayKey(date), {}) }; }
function patchDay(date, patch) { store.kv.set(dayKey(date), { ...dayInfo(date), ...patch }); }

export const GLASS_ML = 250;
export function setWater(date, glasses) { patchDay(date, { water: Math.max(0, Math.round(glasses)) }); }
export function addWater(date, glasses = 1) { setWater(date, dayInfo(date).water + glasses); }
export function setNotes(date, notes) { patchDay(date, { notes }); }

export const EXERCISES = [["Walking (moderate)", 3.5], ["Walking (brisk)", 4.3], ["Running (8 km/h)", 8.3], ["Running (10 km/h)", 9.8], ["Running (12 km/h)", 11.5],
  ["Cycling (leisure)", 4], ["Cycling (moderate)", 6.8], ["Cycling (vigorous)", 10], ["Swimming (moderate)", 5.8], ["Swimming (vigorous)", 9.8],
  ["Strength training", 5], ["Yoga", 2.5], ["HIIT", 8], ["Elliptical", 5], ["Rowing machine", 7], ["Stair climbing", 8.8], ["Cricket (batting/bowling)", 5],
  ["Football / Soccer", 7], ["Badminton", 5.5], ["Tennis", 7.3], ["Basketball", 6.5], ["Dancing", 5], ["Hiking", 6], ["Jump rope", 11], ["Housework", 3.3], ["Gardening", 3.8]];
/** Best-guess MET entry for a free-text activity ("walked", "cricket nets", "gym"). */
export function findExercise(text) {
  const t = String(text || "").toLowerCase();
  const alias = [[/run|jog/, "Running (8 km/h)"], [/brisk/, "Walking (brisk)"], [/walk|stroll/, "Walking (moderate)"], [/cycl|bike|biking/, "Cycling (moderate)"], [/swim/, "Swimming (moderate)"],
    [/gym|weight|strength|lift/, "Strength training"], [/yoga|stretch/, "Yoga"], [/hiit|circuit/, "HIIT"], [/cricket|nets/, "Cricket (batting/bowling)"], [/football|soccer/, "Football / Soccer"],
    [/badminton/, "Badminton"], [/tennis/, "Tennis"], [/basket/, "Basketball"], [/danc/, "Dancing"], [/hik|trek/, "Hiking"], [/rope|skip/, "Jump rope"], [/row/, "Rowing machine"],
    [/stair/, "Stair climbing"], [/ellip|cross ?trainer/, "Elliptical"], [/house|clean/, "Housework"], [/garden/, "Gardening"]];
  for (const [re, name] of alias) if (re.test(t)) return EXERCISES.find((e) => e[0] === name);
  return null;
}
export const exerciseKcal = (met, minutes, kg = currentWeight()) => r0((met * kg * minutes) / 60);
export function addExercise(date, { name, min = 0, kcal }) {
  const ex = { id: "x" + uid(), name: name || "Exercise", min: Math.max(0, +min || 0), kcal: Math.max(0, r0(kcal)) };
  patchDay(date, { ex: [...dayInfo(date).ex, ex] });
  return ex;
}
export function deleteExercise(date, id) { patchDay(date, { ex: dayInfo(date).ex.filter((e) => e.id !== id) }); }
export const burned = (date) => dayInfo(date).ex.reduce((a, e) => a + (e.kcal || 0), 0);

/** Calories left = goal − food + exercise (same rule as the classic app). */
export function energy(date) {
  const t = store.totals(date), g = store.goals(), ex = burned(date);
  return { goal: g.kcal, food: t.kcal, exercise: ex, left: g.kcal - t.kcal + ex, budget: g.kcal + ex };
}

// ---------- weight ----------
export const weights = () => [...store.kv.get("weights", [])].sort((a, b) => (a.d < b.d ? -1 : 1));
export function logWeight(kg, d = today()) {
  if (!(kg > 0)) return;
  store.kv.set("weights", [...weights().filter((w) => w.d !== d), { d, kg: r1(kg) }].sort((a, b) => (a.d < b.d ? -1 : 1)));
}
export function deleteWeight(d) { store.kv.set("weights", weights().filter((w) => w.d !== d)); }
export function currentWeight() { const w = weights(); return w.length ? w[w.length - 1].kg : profile()?.weight || 70; }

// ---------- profile & goal maths ----------
export const ACTIVITY = [["Sedentary (desk job)", 1.2], ["Lightly active", 1.375], ["Active", 1.55], ["Very active", 1.725]];
export const RATES = [[-1, "Lose 1 kg a week"], [-0.75, "Lose 0.75 kg a week"], [-0.5, "Lose 0.5 kg a week"], [-0.25, "Lose 0.25 kg a week"], [0, "Keep my weight"], [0.25, "Gain 0.25 kg a week"], [0.5, "Gain 0.5 kg a week"]];
export const profile = () => store.kv.get("profile", null);
export function setProfile(p) { store.kv.set("profile", p); }
export const bmr = (p) => 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === "m" ? 5 : -161);
export const maintenance = (p) => bmr(p) * ACTIVITY[p.activity ?? 0][1];
export const targetKcal = (p) => Math.max(p.sex === "m" ? 1500 : 1200, Math.round((maintenance(p) + ((p.rate || 0) * 7700) / 7) / 10) * 10);
export function tdee() { const p = profile(); return p ? maintenance({ ...p, weight: currentWeight() }) : null; }
/** grams from a kcal goal and a % split */
export const macroGrams = (kcal, pPct, cPct, fPct) => ({ p: r0((kcal * pPct) / 400), c: r0((kcal * cPct) / 400), f: r0((kcal * fPct) / 900) });
export function macroPct() {
  const g = store.goals(); const k = g.p * 4 + g.c * 4 + g.f * 9 || 1;
  return { p: r0((g.p * 400) / k), c: r0((g.c * 400) / k), f: Math.max(0, 100 - r0((g.p * 400) / k) - r0((g.c * 400) / k)) };
}

// ---------- streak ----------
export function streak() {
  let n = 0, d = today();
  if (!store.totals(d).count) d = addDays(d, -1);
  while (store.totals(d).count) { n++; d = addDays(d, -1); }
  return n;
}

// ---------- saved meals ----------
export const savedMeals = () => store.kv.get("savedMeals", []);
export function saveMeal(name, entries) {
  const items = entries.map(({ name, foodId, amount, unit, kcal, p, c, f, dish }) => ({ name, foodId, amount, unit, kcal, p, c, f, dish }));
  store.kv.set("savedMeals", [{ id: "s" + uid(), name: name || "My meal", items }, ...savedMeals()]);
}
export function deleteSavedMeal(id) { store.kv.set("savedMeals", savedMeals().filter((s) => s.id !== id)); }

// ---------- my foods (custom, per 100 g/ml) ----------
export const myFoods = () => store.kv.get("customFoods", []);
export function saveMyFood(f) {
  const list = myFoods(); const i = list.findIndex((x) => x.id === f.id);
  const food = { cat: "My Foods", tags: f.barcode || "", ...f, id: f.id || "c" + uid() };
  if (i >= 0) list[i] = food; else list.unshift(food);
  store.kv.set("customFoods", [...list]);
  return food;
}
export function deleteMyFood(id) { store.kv.set("customFoods", myFoods().filter((f) => f.id !== id)); }
