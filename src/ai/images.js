// Dish image pipeline: one consistent studio cut-out per dish, generated once and cached.
// Generators (in order, each optional):
//   openai     – gpt-image-2.6-flare with native transparent background (best, ~2 cents)
//   gemini     – Gemini image model, matte cut-out (paid tier)
//   cloudflare – FLUX on Workers AI via the relay, matte cut-out (free daily allowance)
// Fallback: a consistent stoneware-bowl illustration (offline, instant), upgraded later when a generator is available.
import * as store from "../core/store.js";
import { emit } from "../core/bus.js";
import { dishEmoji, dishPalette, isLiquidName } from "../data/foods.js";
import { matte, normalize, loadImage, toCanvas, toBlob, fallbackArt } from "./matte.js";

export const IMAGE_GENERATORS = {
  openai: { name: "OpenAI (transparent)", keyField: "openaiKey", modelField: "openaiImageModel", def: "gpt-image-2.6-flare", get: "platform.openai.com → API keys (about 2 cents per dish)" },
  gemini: { name: "Gemini image", keyField: "geminiKey", modelField: "geminiImageModel", def: "gemini-3.1-flash-lite-image", get: "uses your Gemini key (paid tier)" },
  cloudflare: { name: "Cloudflare FLUX (free)", keyField: null, modelField: "cfImageModel", def: "@cf/black-forest-labs/flux-1-schnell", get: "runs in your relay, free daily allowance" },
};
const DEFAULT_IMAGE_CHAIN = ["openai", "cloudflare", "gemini"];
export function imageChain() {
  const s = store.settings();
  const c = Array.isArray(s.imageChain) && s.imageChain.length ? s.imageChain.filter((x) => IMAGE_GENERATORS[x.id]) : DEFAULT_IMAGE_CHAIN.map((id) => ({ id, on: true }));
  for (const id of DEFAULT_IMAGE_CHAIN) if (!c.some((x) => x.id === id)) c.push({ id, on: true });
  return c;
}
const relay = () => (store.settings().relayUrl || "").trim().replace(/\/+$/, "");
function ready(id) {
  const s = store.settings(), g = IMAGE_GENERATORS[id];
  if (g.keyField && !s[g.keyField]) return false;
  if (id === "cloudflare" && !relay()) return false;
  const c = COOL[id]; return !(c && c > Date.now());
}
export const generatorReady = () => navigator.onLine && imageChain().some((c) => c.on && ready(c.id));
const COOL = {};

export function stylePrompt(name, transparent) {
  const drink = isLiquidName(name);
  const vessel = drink
    ? /coffee|kaapi/i.test(name) ? "served South-Indian style in a stainless steel tumbler and dabarah" : "in a simple clear glass"
    : /idli|dosa|vada|pongal|upma|uthappam|adai|appam|parotta|meals|thali/i.test(name) ? "served on a fresh green banana leaf" : "in a simple dark matte stoneware bowl or plate";
  const bg = transparent
    ? "Isolated subject on a fully transparent background, no backdrop, no floor, no cast shadow."
    : "Isolated on a plain, pure white seamless background (#FFFFFF), no cast shadow on the background, nothing else in frame.";
  return `Professional studio food photograph of a single serving of ${name}, ${vessel}. Three-quarter 45-degree hero angle, the whole dish visible and centred with generous margin. Soft diffused key light from the upper left, gentle specular highlights, rich true-to-life colour, appetising, high-end food magazine style. ${bg} No text, no hands, no cutlery, no props, no garnish scattered outside the dish.`;
}

async function genOpenAI(name) {
  const s = store.settings();
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + s.openaiKey },
    body: JSON.stringify({ model: openaiModel(s.openaiImageModel), prompt: stylePrompt(name, true), size: "1024x1024", quality: "low", background: "transparent", output_format: "png", n: 1 }),
  });
  if (!res.ok) throw Object.assign(new Error("openai " + res.status), { status: res.status });
  const j = await res.json();
  const img = await loadImage("data:image/png;base64," + j.data[0].b64_json);
  return { canvas: toCanvas(img), transparent: true };
}
async function genGemini(name) {
  const s = store.settings();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.geminiImageModel || IMAGE_GENERATORS.gemini.def)}:generateContent`, {
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": s.geminiKey },
    body: JSON.stringify({ contents: [{ parts: [{ text: stylePrompt(name, false) }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } } }),
  });
  if (!res.ok) throw Object.assign(new Error("gemini " + res.status), { status: res.status });
  const j = await res.json();
  const part = (j.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData || p.inline_data);
  if (!part) throw new Error("gemini: no image");
  const d = part.inlineData || part.inline_data;
  const img = await loadImage(`data:${d.mimeType || d.mime_type || "image/png"};base64,${d.data}`);
  return { canvas: toCanvas(img), transparent: false };
}
async function genCloudflare(name) {
  const s = store.settings();
  const res = await fetch(relay() + "/image", {
    method: "POST", headers: { "content-type": "application/json", ...(s.relayKey ? { "x-relay-key": s.relayKey } : {}) },
    body: JSON.stringify({ prompt: stylePrompt(name, false), model: s.cfImageModel || IMAGE_GENERATORS.cloudflare.def }),
  });
  if (!res.ok) throw Object.assign(new Error("cloudflare " + res.status), { status: res.status });
  const j = await res.json();
  if (!j.image) throw new Error("cloudflare: no image");
  const img = await loadImage("data:image/jpeg;base64," + j.image);
  return { canvas: toCanvas(img), transparent: false };
}
// gpt-image-1, -1-mini, -1.5 and chatgpt-image-latest were retired on 1 Dec 2026 → use the current transparent-capable model.
function openaiModel(m) { return !m || /^(gpt-image-1(\b|-|\.)|chatgpt-image|dall-e)/.test(m) ? "gpt-image-2.6-flare" : m; }

const GEN = { openai: genOpenAI, gemini: genGemini, cloudflare: genCloudflare };

// ---- queue ----
const jobs = new Map(); // key -> promise
const status = new Map(); // key -> "generating"
let running = 0; const waiting = [];
const slot = () => new Promise((r) => { if (running < 2) { running++; r(); } else waiting.push(r); });
const release = () => { running--; const n = waiting.shift(); if (n) { running++; n(); } };

export const imageStatus = (key) => status.get(key) || null;

async function storeCanvas(key, name, canvasEl, source) {
  const blob = await toBlob(canvasEl);
  return store.putImage({ key, name, blob, source, at: Date.now() });
}

/** Make sure a dish has an image. Safe to call repeatedly. */
export function ensureImage(key, name, { force = false } = {}) {
  if (!key) return Promise.resolve(null);
  if (jobs.has(key)) return jobs.get(key);
  const job = (async () => {
    const prev = await store.getImage(key);
    const existing = force ? null : prev;
    if (existing && (existing.source !== "art" || !generatorReady())) return existing;
    if (!generatorReady()) {
      return prev || storeCanvas(key, name, fallbackArt(dishEmoji(name)), "art");
    }
    status.set(key, "generating");
    emit("image:status", { key, status: "generating" });
    await slot();
    try {
      for (const { id, on } of imageChain()) {
        if (!on || !ready(id)) continue;
        try {
          const out = await GEN[id](name);
          const cut = out.transparent ? out.canvas : matte(out.canvas);
          return await storeCanvas(key, name, normalize(cut), id);
        } catch (e) {
          COOL[id] = Date.now() + (e.status === 401 || e.status === 403 || e.status === 404 ? 600e3 : 90e3);
        }
      }
      return prev || storeCanvas(key, name, fallbackArt(dishEmoji(name)), "art");
    } finally {
      release();
      status.delete(key);
      emit("image:status", { key, status: null });
    }
  })().finally(() => jobs.delete(key));
  jobs.set(key, job);
  return job;
}

export async function regenerate(key, name) {
  for (const k in COOL) delete COOL[k];
  return ensureImage(key, name, { force: true });
}
