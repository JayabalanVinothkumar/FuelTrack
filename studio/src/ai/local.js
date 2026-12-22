// On-device companion: works offline or without keys. Parses simple food sentences against the local DB,
// runs the same tools as the AI agent, and "streams" its reply so the experience feels identical.
import { searchFoods } from "../data/foods.js";
import { runTool, customFoods, dayPayload, frequentFoods } from "./tools.js";
import * as store from "../core/store.js";
import { MEALS, sleep, r0, addDays } from "../core/util.js";
import { findExercise } from "../core/life.js";

const NUM_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, couple: 2, few: 3 };
const UNIT_RE = /^(\d+(?:[.,]\d+)?)\s*(g|gm|gms|grams?|kg|ml|l|litre|liter)\b/i;
const COUNTABLE = /(cup|cups|glass|glasses|plate|plates|bowl|bowls|piece|pieces|pcs|slice|slices|tumbler|scoop|tbsp|tsp|handful)\b/i;

async function stream(text, append) {
  // reveal in small word groups for the same streaming feel as the AI
  const parts = text.match(/\S+\s*/g) || [];
  for (const p of parts) { append(p); await sleep(28 + Math.random() * 40); }
}

function parseChunk(raw) {
  let s = raw.toLowerCase().trim().replace(/^(i\s+)?(had|ate|have|drank|got|just|also|some|for (breakfast|lunch|dinner|snacks?))\s+/g, "").trim();
  let qty = 1, grams = null, unitWord = null;
  const u = s.match(UNIT_RE);
  if (u) {
    const n = parseFloat(u[1].replace(",", "."));
    const unit = u[2].toLowerCase();
    grams = unit === "kg" || unit === "l" || unit.startsWith("lit") ? n * 1000 : n;
    s = s.slice(u[0].length).replace(/^\s*of\s+/, "");
  } else {
    const m = s.match(/^(\d+(?:[.,]\d+)?|a|an|one|two|three|four|five|six|half|couple|few)\b\s*(of\s+)?/);
    if (m) { qty = NUM_WORDS[m[1]] ?? parseFloat(m[1].replace(",", ".")); s = s.slice(m[0].length); }
    const c = s.match(COUNTABLE);
    if (c) { unitWord = c[1]; s = s.replace(COUNTABLE, " ").replace(/\bof\b/, " "); }
  }
  s = s.replace(/\b(for|at|in|this|morning|evening|today|yesterday|please|my|with)\b/g, " ").replace(/\s+/g, " ").trim();
  return { text: s, qty, grams, unitWord };
}

export async function localReply(userMsg, ctx, append, note = {}) {
  const text = (userMsg.text || "").trim();
  const lower = text.toLowerCase();
  const prefix = note.offline ? "(offline) " : note.busy ? "" : "";

  if (userMsg.imageData && !text) {
    return stream(`${prefix}I can't look at photos ${note.offline ? "while you're offline" : "without an AI service set up"}, but tell me what's on the plate and I'll log it.`, append);
  }
  // water: "2 glasses of water", "drank water", "1 litre water"
  if (/\bwater\b/.test(lower) && !/(coconut|rice|melon)/.test(lower)) {
    const l = lower.match(/(\d+(?:[.,]\d+)?)\s*(l|litre|liter|liters|litres)\b/), ml = lower.match(/(\d+)\s*ml\b/);
    const n = l ? Math.round((parseFloat(l[1].replace(",", ".")) * 1000) / 250) : ml ? Math.max(1, Math.round(+ml[1] / 250)) : (NUM_WORDS[(lower.match(/\b(a|an|one|two|three|four|five|six)\b/) || [])[1]] || +((lower.match(/(\d+)/) || [])[1]) || 1);
    const r = await runTool("log_water", { glasses: n }, ctx);
    return stream(r.water_glasses >= r.goal ? `${r.water_glasses} glasses — water goal done for today! 💧` : `Added ${n} ${n === 1 ? "glass" : "glasses"} of water — ${r.water_glasses} of ${r.goal} today.`, append);
  }
  // weight: "weight 72.4", "I'm 72 kg", "weighed 71.8kg"
  const wm = lower.match(/(?:weigh(?:t|ed)?|i'?m|i am)\D{0,12}(\d{2,3}(?:[.,]\d)?)\s*(?:kg|kilo)/) || lower.match(/^weight\s*(\d{2,3}(?:[.,]\d)?)/);
  if (wm) {
    const r = await runTool("log_weight", { kg: parseFloat(wm[1].replace(",", ".")) }, ctx);
    if (r.error) return stream(r.error, append);
    const prev = r.previous ? ` (${r.saved_kg - r.previous.kg > 0 ? "+" : ""}${Math.round((r.saved_kg - r.previous.kg) * 10) / 10} kg since ${r.previous.d})` : "";
    return stream(`Saved ${r.saved_kg} kg${prev}.`, append);
  }
  // exercise: "walked 30 min", "1 hour cricket", "gym 45 minutes"
  const em = lower.match(/(\d+(?:[.,]\d+)?)\s*(min|mins|minutes|hr|hrs|hour|hours|h)\b/) || (/\b(an|one) hour\b/.test(lower) ? ["", "1", "hour"] : null);
  if (em && findExercise(lower)) {
    const min = Math.round(parseFloat(String(em[1]).replace(",", ".")) * (/^h/.test(em[2]) ? 60 : 1));
    const kc = lower.match(/(\d+)\s*(kcal|cal|calories)/);
    const r = await runTool("log_exercise", { activity: lower, minutes: min, kcal: kc ? +kc[1] : undefined }, ctx);
    return stream(`Nice — ${r.logged.name.toLowerCase()} for ${r.logged.minutes} min, about ${r.logged.kcal} kcal burned. ${r.day.kcal_left >= 0 ? `${r.day.kcal_left.toLocaleString()} kcal left today.` : `${Math.abs(r.day.kcal_left).toLocaleString()} kcal over today.`}`, append);
  }
  // remove / undo
  if (/^(undo|delete|remove)\b/.test(lower)) {
    const day = store.entries(ctx.date);
    const target = lower.replace(/^(undo|delete|remove)\s*(the\s+)?(last\s*)?/, "").trim();
    const e = target ? [...day].reverse().find((x) => x.name.toLowerCase().includes(target)) : day[day.length - 1];
    if (!e) return stream("I couldn't find that in today's list.", append);
    await runTool("delete_entry", { entry_id: e.id }, ctx);
    const left = dayPayload(ctx.date).kcal_left;
    return stream(`Removed ${e.name}. You've got ${r0(left).toLocaleString()} kcal left.`, append);
  }
  // status
  if (/how (am i|'?m i) doing|how much|left|remaining|total|summary/.test(lower) && !/\d/.test(lower)) {
    const d = dayPayload(ctx.date);
    if (!d.entries.length) return stream("Nothing logged yet today — a clean slate!", append);
    return stream(`So far ${d.totals.kcal.toLocaleString()} kcal with ${d.totals.protein} g protein. ${d.kcal_left >= 0 ? `${d.kcal_left.toLocaleString()} kcal left` : `${Math.abs(d.kcal_left).toLocaleString()} kcal over — no stress`}.`, append);
  }
  // usual / same as yesterday
  if (/same as yesterday|my usual|usual (breakfast|lunch|dinner)/.test(lower)) {
    const meal = MEALS.find((m) => lower.includes(m.toLowerCase()));
    const y = store.entries(addDays(ctx.date, -1)).filter((e) => !meal || e.meal === meal);
    const src = y.length ? y : frequentFoods(30, 3).map((f) => ({ name: f.name, amount: f.usual_amount, unit: f.unit, kcal: f.kcal }));
    if (!src.length) return stream("I don't know your usual yet — tell me what you had and I'll remember.", append);
    const res = await runTool("log_food", { meal, items: src.map((e) => ({ name: e.name, food_id: e.foodId, amount: e.amount, unit: e.unit, kcal: e.kcal, protein: e.p, carbs: e.c, fat: e.f })) }, ctx);
    return stream(`Logged your usual: ${res.logged.map((x) => x.name).join(", ")}. ${res.day.kcal_left.toLocaleString()} kcal left today.`, append);
  }

  // food sentence
  const meal = MEALS.find((m) => lower.includes(m.toLowerCase()));
  const chunks = text.split(/,|\band\b|\+|&|\bwith\b|\n/i).map((c) => c.trim()).filter(Boolean);
  const items = [], unknown = [];
  for (const ch of chunks) {
    const p = parseChunk(ch);
    if (!p.text) continue;
    const best = searchFoods(p.text, customFoods(), 1)[0];
    if (!best || best.hit / Math.max(1, p.text.split(" ").length) < 0.5) { unknown.push(ch); continue; }
    const f = best.food;
    const amount = p.grams ?? (p.qty || 1) * f.servingG;
    items.push({ name: f.name, food_id: f.id, amount, unit: f.unit });
  }
  if (!items.length) {
    return stream(`${prefix}${note.busy ? "The AI services are busy right now, and I" : "I"} couldn't match "${text}" to a food I know. Try a simpler name, like "2 idli" or "filter coffee".`, append);
  }
  const res = await runTool("log_food", { meal, items }, ctx);
  const names = res.logged.map((x) => `${x.name.replace(/\s*\(.*?\)/g, "").replace(/,.*$/, "").toLowerCase()} (${x.kcal} kcal)`);
  const list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names.slice(-1) : names[0];
  const left = res.day.kcal_left;
  let reply = `${prefix}Logged ${list}. `;
  reply += left >= 0 ? `${left.toLocaleString()} kcal left today.` : `That's ${Math.abs(left).toLocaleString()} over today — totally fine, tomorrow's a new page.`;
  if (unknown.length) reply += ` I didn't recognise "${unknown.join(", ")}" — tell me more and I'll add it.`;
  if (note.busy && note.busy.length) reply += " (AI services were busy, so I handled this on your phone.)";
  return stream(reply, append);
}
