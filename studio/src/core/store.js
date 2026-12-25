// Persistent store (IndexedDB) with an in-memory mirror for synchronous reads.
// Every mutation emits a bus event so views can react.
import { emit } from "./bus.js";

// ?demo uses a separate diary so test data never touches the real one.
const DB_NAME = new URLSearchParams(location.search).has("demo") ? "fueltrack-demo" : "fueltrack-studio";
const DB_VERSION = 1;
let db;
const mem = { entries: new Map(), messages: new Map(), kv: new Map() };
const imageCache = new Map(); // key -> {key, url, blob, source, status}

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore("entries", { keyPath: "id" }).createIndex("date", "date");
      d.createObjectStore("messages", { keyPath: "id" }).createIndex("date", "date");
      d.createObjectStore("images", { keyPath: "key" });
      d.createObjectStore("kv");
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function tx(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out?.result ?? out);
    t.onerror = () => rej(t.error);
  });
}
const all = (store) => tx(store, "readonly", (s) => s.getAll());

export async function init() {
  db = await open();
  for (const e of await all("entries")) mem.entries.set(e.id, e);
  for (const m of await all("messages")) mem.messages.set(m.id, m);
  const keys = await tx("kv", "readonly", (s) => s.getAllKeys());
  const vals = await tx("kv", "readonly", (s) => s.getAll());
  keys.forEach((k, i) => mem.kv.set(k, vals[i]));
  try { navigator.storage?.persist?.(); } catch {}
}

// ---------- key/value (settings, goals, flags) ----------
export const kv = {
  get: (k, d) => (mem.kv.has(k) ? mem.kv.get(k) : d),
  set(k, v) { mem.kv.set(k, v); tx("kv", "readwrite", (s) => s.put(v, k)); emit("kv", k); },
};

export const DEFAULT_SETTINGS = {
  name: "",
  chain: null, // provider order, see ai/providers.js
  geminiKey: "", geminiModel: "gemini-flash-latest", geminiLiteModel: "gemini-flash-lite-latest",
  apiKey: "", model: "claude-sonnet-5-5",
  openrouterKey: "", openrouterModel: "openrouter/free",
  groqKey: "", groqModel: "qwen/qwen3.6-27b",
  mistralKey: "", mistralModel: "mistral-small-latest",
  cfModel: "@cf/meta/llama-4-scout-17b-16e-instruct",
  openaiKey: "", openaiImageModel: "gpt-image-2.6-flare",
  geminiImageModel: "gemini-3.1-flash-lite-image",
  cfImageModel: "@cf/black-forest-labs/flux-1-schnell",
  imageChain: null,
  relayUrl: "", relayKey: "",
};
export function settings() { return { ...DEFAULT_SETTINGS, ...kv.get("settings", {}) }; }
export function setSettings(patch) { kv.set("settings", { ...kv.get("settings", {}), ...patch }); }

export const DEFAULT_GOALS = { kcal: 2000, p: 110, c: 240, f: 65, water: 8 };
export const goals = () => ({ ...DEFAULT_GOALS, ...kv.get("goals", {}) });

// ---------- entries ----------
export function entries(date) {
  return [...mem.entries.values()].filter((e) => e.date === date).sort((a, b) => a.ts - b.ts);
}
export const allEntries = () => [...mem.entries.values()].sort((a, b) => (a.date === b.date ? a.ts - b.ts : a.date < b.date ? -1 : 1));
export const entry = (id) => mem.entries.get(id);
export function addEntry(e) {
  mem.entries.set(e.id, e);
  tx("entries", "readwrite", (s) => s.put(e));
  emit("entries", { date: e.date, id: e.id, op: "add" });
  return e;
}
export function updateEntry(id, patch) {
  const e = mem.entries.get(id); if (!e) return null;
  Object.assign(e, patch);
  tx("entries", "readwrite", (s) => s.put(e));
  emit("entries", { date: e.date, id, op: "update" });
  return e;
}
export function deleteEntry(id) {
  const e = mem.entries.get(id); if (!e) return null;
  mem.entries.delete(id);
  tx("entries", "readwrite", (s) => s.delete(id));
  emit("entries", { date: e.date, id, op: "delete" });
  return e;
}
export function totals(date) {
  const t = { kcal: 0, p: 0, c: 0, f: 0, count: 0 };
  for (const e of entries(date)) { t.kcal += e.kcal; t.p += e.p; t.c += e.c; t.f += e.f; t.count++; }
  return t;
}
export function datesWithEntries() {
  return [...new Set([...mem.entries.values()].map((e) => e.date))].sort().reverse();
}

// ---------- messages (one thread per day) ----------
export function messages(date) {
  return [...mem.messages.values()].filter((m) => m.date === date).sort((a, b) => a.ts - b.ts);
}
export function addMessage(m) {
  mem.messages.set(m.id, m);
  if (!m.streaming) tx("messages", "readwrite", (s) => s.put(m));
  emit("messages", { date: m.date, id: m.id, op: "add" });
  return m;
}
/** Update a message; pass persist=false while streaming to avoid hammering IndexedDB. */
export function updateMessage(id, patch, persist = true) {
  const m = mem.messages.get(id); if (!m) return null;
  Object.assign(m, patch);
  if (persist) { const { streaming, ...rest } = m; tx("messages", "readwrite", (s) => s.put(rest)); }
  emit("messages", { date: m.date, id, op: "update" });
  return m;
}
export function deleteMessage(id) {
  const m = mem.messages.get(id); if (!m) return;
  mem.messages.delete(id);
  tx("messages", "readwrite", (s) => s.delete(id));
  emit("messages", { date: m.date, id, op: "delete" });
}

// ---------- dish images (transparent PNG cut-outs) ----------
export async function getImage(key) {
  if (imageCache.has(key)) return imageCache.get(key);
  const rec = await tx("images", "readonly", (s) => s.get(key));
  if (rec?.blob) { rec.url = URL.createObjectURL(rec.blob); imageCache.set(key, rec); return rec; }
  return null;
}
export function peekImage(key) { return imageCache.get(key) || null; }
export async function putImage(rec) {
  const { url, ...toStore } = rec;
  await tx("images", "readwrite", (s) => s.put(toStore));
  const old = imageCache.get(rec.key);
  if (old?.url) URL.revokeObjectURL(old.url);
  const withUrl = { ...toStore, url: URL.createObjectURL(rec.blob) };
  imageCache.set(rec.key, withUrl);
  emit("image", { key: rec.key, rec: withUrl });
  return withUrl;
}
export async function deleteImage(key) {
  await tx("images", "readwrite", (s) => s.delete(key));
  const old = imageCache.get(key); if (old?.url) URL.revokeObjectURL(old.url);
  imageCache.delete(key);
  emit("image", { key, rec: null });
}

// ---------- backup ----------
export async function exportAll() {
  return {
    v: 1, app: "fueltrack-studio", at: new Date().toISOString(),
    entries: [...mem.entries.values()], messages: [...mem.messages.values()],
    kv: Object.fromEntries([...mem.kv.entries()].filter(([k]) => k !== "settings")),
  };
}
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const num = (n) => (Number.isFinite(+n) ? +n : 0);
/** Check a parsed backup file. Throws an error with a message for the user. */
export function readBackup(j) {
  if (isObj(j) && isObj(j.state)) throw new Error("This backup is from FuelTrack classic. Restore it in the classic app.");
  if (!isObj(j) || j.app !== "fueltrack-studio" || !Array.isArray(j.entries) || !isObj(j.kv)) throw new Error("This isn't a FuelTrack backup file.");
  if (j.v !== 1) throw new Error("This backup was made by a newer version of FuelTrack. Update the app first.");
  const dated = (x) => isObj(x) && typeof x.id === "string" && x.id && DAY.test(x.date);
  const all = j.entries.filter(dated);
  return {
    at: j.at,
    entries: all.map((e) => ({ ...e, name: String(e.name || "Food"), ts: num(e.ts), kcal: num(e.kcal), p: num(e.p), c: num(e.c), f: num(e.f) })),
    // "streaming" only means the backup was made while a reply was being written
    messages: (Array.isArray(j.messages) ? j.messages : []).filter(dated).map(({ streaming, ...m }) => ({ ...m, text: String(m.text || ""), ts: num(m.ts) })),
    kv: j.kv, skipped: j.entries.length - all.length,
  };
}
// Lists are joined by their id; what is already on this phone wins.
const LISTS = { customFoods: "id", savedMeals: "id", weights: "d" };
function mergeKv(k, mine, theirs) {
  const join = (a, b, id) => { const have = new Set(a.map((x) => x[id])); return [...a, ...b.filter((x) => isObj(x) && x[id] && !have.has(x[id]))]; };
  if (LISTS[k]) return Array.isArray(theirs) ? join(mine || [], theirs, LISTS[k]) : mine;
  if (k.startsWith("day:")) {
    if (!isObj(theirs)) return mine;
    const a = { water: 0, ex: [], notes: "", ...mine }, b = { water: 0, ex: [], notes: "", ...theirs };
    return { ...b, ...a, water: Math.max(num(a.water), num(b.water)), ex: join(a.ex, Array.isArray(b.ex) ? b.ex : [], "id"), notes: a.notes || b.notes };
  }
  return mine === undefined ? theirs : mine;
}
/**
 * Add a backup (from readBackup) to this phone. Nothing on the phone is removed or overwritten.
 * It is written in one transaction, so it either all arrives or nothing changes. Reload the page afterwards.
 */
export function importAll(b) {
  const entries = b.entries.filter((e) => !mem.entries.has(e.id));
  const messages = b.messages.filter((m) => !mem.messages.has(m.id));
  return new Promise((res, rej) => {
    const t = db.transaction(["entries", "messages", "kv"], "readwrite");
    t.oncomplete = () => res({ foods: entries.length });
    t.onabort = () => rej(t.error || new Error("The phone couldn't save the backup."));
    try {
      for (const e of entries) t.objectStore("entries").put(e);
      for (const m of messages) t.objectStore("messages").put(m);
      for (const [k, v] of Object.entries(b.kv)) {
        if (k === "settings") continue; // AI keys never come from a backup
        const merged = mergeKv(k, mem.kv.get(k), v);
        if (merged !== undefined) t.objectStore("kv").put(merged, k);
      }
    } catch (e) { rej(e); t.abort(); }
  });
}
