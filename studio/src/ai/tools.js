// Tools the companion can call. Schemas are JSON-schema (shared by every provider);
// executors run locally against the store, so the agent's actions are real and offline-safe.
import * as store from "../core/store.js";
import { searchFoods, foodById, dishKey, scale, isLiquidName } from "../data/foods.js";
import { uid, r0, r1, addDays, MEALS, mealFor } from "../core/util.js";
import * as life from "../core/life.js";

export const TOOLS = [
  {
    name: "search_foods",
    description: "Search the nutrition database (per 100 g or 100 ml) and the user's own foods and history. Use it before logging to get accurate values. Returns candidates with food_id.",
    parameters: { type: "object", properties: { query: { type: "string", description: "Food name, e.g. 'masala dosa' or 'filter coffee'" } }, required: ["query"] },
  },
  {
    name: "log_food",
    description: "Log one or more foods the user ate. Prefer food_id from search_foods (nutrition is then computed exactly). Without food_id, give your best estimate of kcal and macros for the whole amount.",
    parameters: {
      type: "object",
      properties: {
        meal: { type: "string", enum: MEALS, description: "Meal slot; omit to infer from time of day" },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Short, natural dish name as the user would say it, e.g. 'Masala dosa'" },
              food_id: { type: "string", description: "id from search_foods, if one matched" },
              amount: { type: "number", description: "Total grams (food) or ml (drinks) eaten" },
              unit: { type: "string", enum: ["g", "ml"] },
              kcal: { type: "number", description: "Only when no food_id: estimated kcal for the whole amount" },
              protein: { type: "number" }, carbs: { type: "number" }, fat: { type: "number" },
            },
            required: ["name", "amount"],
          },
        },
      },
      required: ["items"],
    },
  },
  {
    name: "update_entry",
    description: "Change a logged entry: new amount (nutrition scales proportionally), new name, or meal.",
    parameters: { type: "object", properties: { entry_id: { type: "string" }, amount: { type: "number" }, name: { type: "string" }, meal: { type: "string", enum: MEALS } }, required: ["entry_id"] },
  },
  {
    name: "delete_entry",
    description: "Remove a logged entry.",
    parameters: { type: "object", properties: { entry_id: { type: "string" } }, required: ["entry_id"] },
  },
  {
    name: "get_day",
    description: "Get everything logged on a day (with entry_ids), the totals, goals and what's left.",
    parameters: { type: "object", properties: { date: { type: "string", description: "YYYY-MM-DD; omit for the current thread's day" } } },
  },
  {
    name: "get_history",
    description: "Look back over past days: daily totals and the user's most frequent foods, or past entries matching a query (e.g. 'what did I have last Sunday', 'my usual breakfast').",
    parameters: { type: "object", properties: { days: { type: "number", description: "How many days back (default 7, max 60)" }, query: { type: "string" } } },
  },
  {
    name: "log_water",
    description: "Add glasses of water (250 ml each) to the day. Use a negative number to remove.",
    parameters: { type: "object", properties: { glasses: { type: "number" } }, required: ["glasses"] },
  },
  {
    name: "log_exercise",
    description: "Log exercise. Burned calories are added to the day's budget. Give kcal only if the user stated it (e.g. from a watch); otherwise it is estimated from the activity, minutes and their weight.",
    parameters: { type: "object", properties: { activity: { type: "string", description: "e.g. 'Walking (brisk)', 'cricket', 'gym'" }, minutes: { type: "number" }, kcal: { type: "number" } }, required: ["activity", "minutes"] },
  },
  {
    name: "log_weight",
    description: "Record the user's body weight in kg (for today unless a date is given).",
    parameters: { type: "object", properties: { kg: { type: "number" }, date: { type: "string", description: "YYYY-MM-DD" } }, required: ["kg"] },
  },
];

export function customFoods() { return store.kv.get("customFoods", []); }

function foodPayload(f) {
  return { food_id: f.id, name: f.name, unit: f.unit, per_100: { kcal: f.kcal, protein: f.p, carbs: f.c, fat: f.f }, typical_serving: { label: f.serving, amount: f.servingG } };
}
function entryPayload(e) {
  return { entry_id: e.id, name: e.name, meal: e.meal, amount: r0(e.amount), unit: e.unit, kcal: r0(e.kcal), protein: r1(e.p), carbs: r1(e.c), fat: r1(e.f) };
}
export function dayPayload(date) {
  const t = store.totals(date), g = store.goals(), info = life.dayInfo(date), en = life.energy(date);
  return {
    date, entries: store.entries(date).map(entryPayload),
    totals: { kcal: r0(t.kcal), protein: r0(t.p), carbs: r0(t.c), fat: r0(t.f) },
    goals: { kcal: g.kcal, protein: g.p, carbs: g.c, fat: g.f, water_glasses: g.water || 8 },
    exercise: info.ex.map((e) => ({ name: e.name, minutes: e.min, kcal: r0(e.kcal) })), exercise_kcal: r0(en.exercise),
    water_glasses: info.water, weight_kg: life.currentWeight(),
    kcal_left: r0(en.left),
  };
}
export function frequentFoods(days = 30, n = 12) {
  const since = addDays(new Date().toISOString().slice(0, 10), -days);
  const count = new Map();
  for (const e of store.allEntries()) if (e.date >= since) {
    const k = e.name.toLowerCase();
    const c = count.get(k) || { name: e.name, times: 0, amount: e.amount, unit: e.unit, kcal: e.kcal, meals: {} };
    c.times++; c.meals[e.meal] = (c.meals[e.meal] || 0) + 1; c.amount = e.amount; c.unit = e.unit; c.kcal = e.kcal;
    count.set(k, c);
  }
  return [...count.values()].sort((a, b) => b.times - a.times).slice(0, n)
    .map((c) => ({ name: c.name, times: c.times, usual_amount: r0(c.amount), unit: c.unit, kcal: r0(c.kcal), usually: Object.entries(c.meals).sort((a, b) => b[1] - a[1])[0][0] }));
}

/** Build a stored entry from a log item. */
export function makeEntry(item, { date, meal, msgId, source = "agent" }) {
  const f = item.food_id ? foodById(item.food_id) || customFoods().find((x) => x.id === item.food_id) : null;
  const unit = item.unit || f?.unit || (isLiquidName(item.name) ? "ml" : "g");
  const amount = Math.max(1, +item.amount || f?.servingG || 100);
  let n;
  if (f) n = scale(f, amount);
  else n = { kcal: +item.kcal || 0, p: +item.protein || 0, c: +item.carbs || 0, f: +item.fat || 0 };
  if (!n.kcal && (n.p || n.c || n.f)) n.kcal = n.p * 4 + n.c * 4 + n.f * 9;
  const name = (item.name || f?.name || "Food").trim();
  return {
    id: "e" + uid(), date, ts: Date.now(), meal: meal || mealFor(),
    name: name.charAt(0).toUpperCase() + name.slice(1), foodId: f?.id || null, amount, unit,
    kcal: r1(n.kcal), p: r1(n.p), c: r1(n.c), f: r1(n.f),
    dish: dishKey(f && !item.name ? f.name : name), msgId, source,
  };
}

/** Execute a tool call. ctx: {date, msgId, onEntry(entry)} */
export async function runTool(name, args, ctx) {
  const date = ctx.date;
  switch (name) {
    case "search_foods": {
      const q = String(args.query || "");
      const past = store.allEntries().filter((e) => e.name.toLowerCase().includes(q.toLowerCase())).slice(-3)
        .map((e) => ({ from_history: true, name: e.name, amount: r0(e.amount), unit: e.unit, kcal: r0(e.kcal), date: e.date }));
      const res = searchFoods(q, customFoods(), 6).map((x) => foodPayload(x.food));
      return { results: res, history: past };
    }
    case "log_food": {
      const meal = MEALS.includes(args.meal) ? args.meal : undefined;
      const items = Array.isArray(args.items) ? args.items : [];
      const logged = [];
      for (const it of items) {
        if (!it || !it.name) continue;
        const e = store.addEntry(makeEntry(it, { date, meal, msgId: ctx.msgId }));
        ctx.onEntry?.(e);
        logged.push(entryPayload(e));
      }
      return { logged, day: dayPayload(date) };
    }
    case "update_entry": {
      const e = store.entry(args.entry_id);
      if (!e) return { error: "No entry with that id. Call get_day to see entry ids." };
      const patch = {};
      if (args.amount && args.amount > 0 && e.amount) {
        const k = args.amount / e.amount;
        Object.assign(patch, { amount: args.amount, kcal: r1(e.kcal * k), p: r1(e.p * k), c: r1(e.c * k), f: r1(e.f * k) });
      }
      if (args.name) { patch.name = args.name; patch.dish = dishKey(args.name); }
      if (MEALS.includes(args.meal)) patch.meal = args.meal;
      store.updateEntry(e.id, patch);
      return { updated: entryPayload(store.entry(e.id)), day: dayPayload(e.date) };
    }
    case "delete_entry": {
      const e = store.deleteEntry(args.entry_id);
      return e ? { deleted: e.name, day: dayPayload(e.date) } : { error: "No entry with that id." };
    }
    case "log_water": {
      life.addWater(date, Math.round(+args.glasses || 1));
      const w = life.dayInfo(date).water;
      return { water_glasses: w, goal: store.goals().water || 8 };
    }
    case "log_exercise": {
      const m = life.findExercise(args.activity) || life.EXERCISES.find((e) => e[0].toLowerCase() === String(args.activity).toLowerCase());
      const min = Math.max(0, +args.minutes || 0);
      const kcal = +args.kcal > 0 ? +args.kcal : life.exerciseKcal(m ? m[1] : 4, min);
      const ex = life.addExercise(date, { name: m ? m[0] : String(args.activity || "Exercise"), min, kcal });
      return { logged: { name: ex.name, minutes: ex.min, kcal: ex.kcal }, day: dayPayload(date) };
    }
    case "log_weight": {
      const kg = +args.kg; if (!(kg > 20 && kg < 400)) return { error: "That weight looks off — ask the user to confirm (kg)." };
      life.logWeight(kg, args.date || date);
      const all = life.weights();
      return { saved_kg: r1(kg), previous: all.length > 1 ? all[all.length - 2] : null, target_kg: life.profile()?.targetWeight ?? null };
    }
    case "get_day":
      return dayPayload(args.date || date);
    case "get_history": {
      const days = Math.min(60, Math.max(1, +args.days || 7));
      const out = [];
      for (let i = 1; i <= days; i++) {
        const d = addDays(date, -i), t = store.totals(d);
        if (t.count) out.push({ date: d, kcal: r0(t.kcal), protein: r0(t.p), items: store.entries(d).map((e) => `${e.name} (${r0(e.amount)}${e.unit})`).join(", ") });
      }
      const q = (args.query || "").toLowerCase();
      const matches = q ? store.allEntries().filter((e) => e.name.toLowerCase().includes(q)).slice(-10).map(entryPayload) : undefined;
      return { days: out, frequent: frequentFoods(30, 10), ...(matches ? { matches } : {}) };
    }
  }
  return { error: "Unknown tool " + name };
}
