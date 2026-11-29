// The companion: builds context, streams a reply, runs tool calls, and loops until done.
// Emits bus events the thread view animates:
//   "agent:state" {date, busy}
//   "stream" {id, delta}            (new tokens for an assistant message)
//   "tool" {id, name, phase, info}  (tool chip: start/end)
import * as store from "../core/store.js";
import { emit } from "../core/bus.js";
import { uid, today, dayTitle, daySub, mealFor, r0 } from "../core/util.js";
import { streamChat, anyReady } from "./providers.js";
import { TOOLS, runTool, dayPayload, frequentFoods } from "./tools.js";
import { localReply } from "./local.js";
import { ensureImage } from "./images.js";

const busy = new Map(); // date -> AbortController

function systemPrompt(date) {
  const s = store.settings();
  const name = s.name ? s.name : "";
  const freq = frequentFoods(30, 12);
  const day = dayPayload(date);
  return `You are Fuel, a warm, upbeat nutrition companion inside the FuelTrack app.${name ? ` You're chatting with ${name}.` : ""}
The user logs what they eat by chatting with you (or sending a photo of a plate). You keep their food diary with your tools.

Context
- Today is ${today()} (${new Date().toLocaleDateString(undefined, { weekday: "long" })}), local time ${new Date().toTimeString().slice(0, 5)}.
- This conversation is the thread for ${dayTitle(date)}, ${daySub(date)} (${date}). Log food to this day.
- The user mostly eats Tamil Nadu / South Indian food (idli, dosa, sambar, rasam, kuzhambu, poriyal, curd rice, biryani, parotta, filter coffee) and lives in Germany. Use Tamil dish names naturally.
- Day so far: ${JSON.stringify(day)}
- Their usual foods (last 30 days): ${JSON.stringify(freq)}

How to work
- When they mention food: call search_foods for each dish (in parallel when possible), then log_food once with all items. Pick sensible portions: piece counts × typical serving (e.g. 1 idli ≈ 40 g, 1 dosa ≈ 85 g, 1 cup sambar ≈ 240 ml-ish → log grams), drinks in ml.
- If nothing in the database fits, still log it with your best kcal/macro estimate.
- For photos: identify each item and portion, then log. Mention anything you were unsure about in a few words.
- "My usual"/"same as yesterday": use get_history, then log.
- To fix or remove something, use get_day for entry ids, then update_entry/delete_entry.
- Water ("2 glasses of water"), exercise ("walked 40 min", "1 hour cricket") and weight ("I'm 72.4 kg today") have their own tools: log_water, log_exercise, log_weight. Exercise calories add to the day's budget.
- Never claim you logged something unless the tool returned it.

Style
- Friendly, personal and brief: 1–3 short sentences after acting. No lists or markdown headings, no tables.
- After logging, say what you logged in plain words and how many kcal are left today (or how much over, kindly). Occasionally add one small, genuinely useful nudge (protein, water, balance) — never preachy.
- Use the user's language. At most one emoji, and only if it fits.`;
}

/** Convert the day's stored thread into normalised provider messages (compact). */
function historyFor(date) {
  const out = [];
  for (const m of store.messages(date).slice(-24)) {
    if (m.role === "user") out.push({ role: "user", text: m.text || "(photo)", image: m.imageData || undefined });
    else if (m.role === "assistant" && !m.error) {
      const logged = (m.entryIds || []).map((id) => store.entry(id)).filter(Boolean)
        .map((e) => `${e.name} ${r0(e.amount)}${e.unit} ${r0(e.kcal)}kcal [entry_id ${e.id}]`);
      const text = (m.text || "") + (logged.length ? `\n(logged: ${logged.join("; ")})` : "");
      if (text.trim()) out.push({ role: "assistant", text });
    }
  }
  // only the latest user photo is sent as an image, older ones as text
  let seen = false;
  for (let i = out.length - 1; i >= 0; i--) if (out[i].image) { if (seen) delete out[i].image; seen = true; }
  return out;
}

export const isBusy = (date) => busy.has(date);
export function stop(date) { busy.get(date)?.abort(); }

/** Send a user message (text and/or photo) on a day and run the companion. */
export async function send(date, { text = "", imageData = null, imageThumb = null }) {
  if (busy.has(date)) return;
  const userMsg = store.addMessage({ id: "m" + uid(), date, role: "user", text: text.trim(), imageData, imageThumb, ts: Date.now() });
  await respond(date, userMsg);
}

async function respond(date, userMsg) {
  const ctrl = new AbortController();
  busy.set(date, ctrl);
  emit("agent:state", { date, busy: true });
  const msg = store.addMessage({ id: "m" + uid(), date, role: "assistant", text: "", entryIds: [], ts: Date.now() + 1, streaming: true });
  const ctx = {
    date, msgId: msg.id,
    onEntry: (e) => {
      store.updateMessage(msg.id, { entryIds: [...(store.messages(date).find((m) => m.id === msg.id)?.entryIds || []), e.id] }, false);
      ensureImage(e.dish, e.name);
    },
  };
  const appendText = (delta) => {
    const cur = store.messages(date).find((m) => m.id === msg.id);
    cur.text += delta;
    emit("stream", { id: msg.id, delta });
  };

  try {
    if (!anyReady() || !navigator.onLine) {
      await localReply(userMsg, ctx, appendText, { offline: !navigator.onLine });
    } else {
      const convo = historyFor(date).filter((m) => m !== undefined);
      // the user message we just added is already the last item
      let via = "";
      for (let round = 0; round < 6; round++) {
        const calls = [];
        let text = "";
        for await (const ev of streamChat({ system: systemPrompt(date), messages: convo, tools: TOOLS }, { signal: ctrl.signal })) {
          if (ev.type === "text") { text += ev.delta; appendText(ev.delta); }
          else if (ev.type === "tool_call") calls.push(ev);
          else if (ev.type === "done") via = ev.via;
        }
        if (!calls.length) break;
        if (text && !/\s$/.test(text)) appendText(" ");
        convo.push({ role: "assistant", text, toolCalls: calls });
        const results = await Promise.all(calls.map(async (c) => {
          emit("tool", { id: msg.id, name: c.name, phase: "start", args: c.args });
          const result = await runTool(c.name, c.args || {}, ctx);
          emit("tool", { id: msg.id, name: c.name, phase: "end", args: c.args, result });
          return { role: "tool", toolCallId: c.id, name: c.name, result };
        }));
        convo.push(...results);
      }
      store.updateMessage(msg.id, { via }, false);
    }
  } catch (e) {
    if (ctrl.signal.aborted) {
      // stopped by the user: keep what was said
    } else if (e.message === "offline" || e.message === "no-provider" || /busy/.test(e.message)) {
      // fall back to the on-device companion so logging still works
      const note = e.message === "offline" ? { offline: true } : { busy: e.tried || [] };
      await localReply(userMsg, ctx, appendText, note);
    } else {
      store.updateMessage(msg.id, { error: e.message }, false);
      appendText(store.messages(date).find((m) => m.id === msg.id).text ? "" : "Hmm, something went wrong on my side. Try again?");
    }
  } finally {
    const final = store.messages(date).find((m) => m.id === msg.id);
    if (final && !final.text.trim() && !(final.entryIds || []).length) appendText("Done.");
    store.updateMessage(msg.id, { streaming: false, text: (final?.text || "").trim() }, true);
    busy.delete(date);
    emit("agent:state", { date, busy: false });
  }
}

/** First-open greeting for an empty day (no network needed). */
export function greeting(date) {
  const h = new Date().getHours();
  const hi = h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const n = store.settings().name;
  if (date !== today()) return `Nothing logged for ${dayTitle(date).toLowerCase() === "yesterday" ? "yesterday" : "this day"} yet. Tell me what you had and I'll add it here.`;
  return `${hi}${n ? ", " + n : ""}! What did you have${mealFor() === "Breakfast" ? " for breakfast" : ""}? Type it, snap the plate, or scan a barcode.`;
}
