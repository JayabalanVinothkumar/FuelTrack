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
