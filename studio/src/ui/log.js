// Manual actions (search, quick add, saved meals, scans, water, exercise…) still land in the day's
// conversation, so the thread stays the single story of the day: a small user line, then Fuel's
// streamed confirmation with the food cards.
import * as store from "../core/store.js";
import { emit } from "../core/bus.js";
import { uid, r0, sleep } from "../core/util.js";
import { ensureImage } from "../ai/images.js";
import { energy } from "../core/life.js";

export function leftLine(date) {
  const { left } = energy(date);
  return left >= 0 ? `${r0(left).toLocaleString()} kcal left today.` : `${r0(-left).toLocaleString()} kcal over today — no stress.`;
}

/**
 * @param {string} date
 * @param {{userText:string, entries?:object[], reply:string|((entries)=>string)}} o
 *   entries: entry objects without msgId (from makeEntry); they're stored and attached to the reply.
 */
export async function logToThread(date, { userText, entries = [], reply }) {
  if (userText) store.addMessage({ id: "m" + uid(), date, role: "user", text: userText, ts: Date.now() });
  const msg = store.addMessage({ id: "m" + uid(), date, role: "assistant", text: "", entryIds: [], ts: Date.now() + 1, streaming: true });
  const saved = entries.map((e, i) => store.addEntry({ ...e, msgId: msg.id, ts: Date.now() + i }));
  store.updateMessage(msg.id, { entryIds: saved.map((e) => e.id) }, false);
  saved.forEach((e) => ensureImage(e.dish, e.name));
  const text = typeof reply === "function" ? reply(saved) : reply;
  for (const w of text.match(/\S+\s*/g) || []) { msg.text += w; emit("stream", { id: msg.id, delta: w }); await sleep(26); }
  store.updateMessage(msg.id, { streaming: false }, true);
  return saved;
}

export const names = (list) => {
  const n = list.map((e) => e.name.replace(/\s*\(.*?\)/g, ""));
  return n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n[n.length - 1] : n[0] || "";
};
export const kcalOf = (list) => r0(list.reduce((a, e) => a + (e.kcal || 0), 0));
