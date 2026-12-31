// What is in the picture? Asks the first AI service that is ready, and logs nothing: the person checks the answer first.
import * as store from "../studio/src/core/store.js";
import { FOODS, dishKey, scale, isLiquidName } from "../studio/src/data/foods.js";
import { r1 } from "../studio/src/core/util.js";
import * as prov from "../studio/src/ai/providers.js";
import { frequentFoods } from "../studio/src/ai/tools.js";

export const hasKey = () => prov.chain().some((c) => { const s = prov.status(c.id); return c.on && (s.ok || s.cool); });

const N = { type: "number" }, T = { type: "string" };
const MEAL = {
  name: "report_meal", description: "Report every food you can see in the photo.",
  parameters: { type: "object", required: ["title", "sure", "items"], properties: {
    title: { ...T, description: "Short name for the whole meal, e.g. 'Idli with sambar'" },
    sure: { ...N, description: "0 to 100: how sure you are about the foods and amounts" },
    items: { type: "array", description: "Up to 8 foods, the biggest first. Empty if there is no food in the photo.", items: { type: "object", required: ["name", "amount", "unit", "kcal", "protein", "carbs", "fat", "x", "y"], properties: {
      name: T, amount: { ...N, description: "Total grams, or ml for drinks" }, unit: { type: "string", enum: ["g", "ml"] },
      portion: { ...T, description: "The amount in kitchen words, e.g. '2 pieces' or '1 tbsp'" },
      kcal: { ...N, description: "For the whole amount" }, protein: N, carbs: N, fat: N,
      x: { ...N, description: "Middle of this food in the photo, percent from the left" }, y: { ...N, description: "Percent from the top" },
      check: { type: "boolean", description: "true if the amount is hard to see and the person should check it" } } } } } },
};
const LABEL = {
  name: "report_label", description: "Report the nutrition table on the packaging.",
  parameters: { type: "object", required: ["found"], properties: {
    found: { type: "boolean", description: "false if no nutrition table can be read" }, name: { ...T, description: "Product name, if visible" }, unit: { type: "string", enum: ["g", "ml"] },
    kcal: { ...N, description: "kcal (not kJ) per 100 g or 100 ml" }, protein: { ...N, description: "per 100" }, carbs: { ...N, description: "per 100" }, fat: { ...N, description: "per 100" }, serving: { ...N, description: "Grams or ml in one serving, if printed" } } },
};

/** One question, one tool call back. Some models answer with plain JSON instead, which is fine too. */
async function ask(tool, system, text, image, signal) {
  let out = null, said = "";
  for await (const ev of prov.streamChat({ system, tools: [tool], messages: [{ role: "user", text, image }] }, { signal })) {
    if (ev.type === "tool_call" && ev.name === tool.name) out ||= ev.args;
    else if (ev.type === "text") said += ev.delta;
  }
  if (!out) try { out = JSON.parse(said.slice(said.indexOf("{"), said.lastIndexOf("}") + 1)); } catch {}
  if (!out) throw new Error("no-answer");
  return out;
}
/** A sentence for the person when it goes wrong. */
export function why(e) {
  if (!navigator.onLine || e.message === "offline") return { text: "You're offline. Reading a picture needs internet." };
  if (prov.chain().some((c) => c.on && prov.status(c.id).txt === "key rejected")) return { text: "An AI key was rejected. Check your keys.", keys: true };
  return { text: "The AI service didn't answer. Try again in a moment." };
}
export const again = () => prov.clearCooldowns();

const num = (n) => (Number.isFinite(+n) && +n > 0 ? +n : 0), cap = (s) => s[0].toUpperCase() + s.slice(1);
// dishes that only one food in the list can mean
const BY_KEY = new Map(); for (const f of FOODS) { const k = dishKey(f.name); BY_KEY.set(k, BY_KEY.has(k) || k === "food" ? null : f); }
export async function readMeal(image, signal) {
  const usual = frequentFoods(30, 12).map((f) => f.name).join(", ");
  const r = await ask(MEAL, `You look at photos of meals for a calorie diary and answer only by calling report_meal. The person mostly eats South Indian food and lives in Germany.${usual ? ` Foods they often log: ${usual}.` : ""} Name each food separately, include oil, chutney, dressing and drinks. Judge amounts from the plate and cutlery. Be honest in "sure".`, "What is on this plate?", image, signal);
  const items = (Array.isArray(r.items) ? r.items : []).filter((x) => x && x.name).slice(0, 8).map((x) => {
    const name = cap(String(x.name).trim()).slice(0, 60), amount = Math.round(num(x.amount)) || 100, f = BY_KEY.get(dishKey(name)); // the app's own numbers win when it knows the dish
    const n = f ? scale(f, amount) : { kcal: num(x.kcal), p: num(x.protein), c: num(x.carbs), f: num(x.fat) };
    if (!n.kcal) n.kcal = n.p * 4 + n.c * 4 + n.f * 9;
    return { name, amount, unit: f?.unit || (x.unit === "ml" || isLiquidName(name) ? "ml" : "g"), portion: String(x.portion || "").slice(0, 30), kcal: r1(n.kcal), p: r1(n.p), c: r1(n.c), f: r1(n.f), check: x.check === true, x: num(x.x), y: num(x.y) };
  });
  return { title: cap(String(r.title || items[0]?.name || "Meal").trim()).slice(0, 60), sure: Math.min(100, Math.round(num(r.sure) <= 1 ? num(r.sure) * 100 : num(r.sure))), items };
}
export async function readLabel(image, signal) {
  const r = await ask(LABEL, "You read nutrition tables on food packaging, often German, and answer only by calling report_label. Copy the numbers exactly. Never guess a number that you can't read.", "Read this nutrition table.", image, signal);
  return r.found === false || !num(r.kcal) ? null : { name: String(r.name || "").slice(0, 60), unit: r.unit === "ml" ? "ml" : "g", kcal: num(r.kcal), p: num(r.protein), c: num(r.carbs), f: num(r.fat), servingG: num(r.serving) || 100 };
}
