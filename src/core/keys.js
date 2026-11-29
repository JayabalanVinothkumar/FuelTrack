// Keys file support (fueltrack-keys.txt): "key = value" lines or JSON. Placeholders are ignored.
import * as store from "./store.js";

const FIELDS = {
  name: "name",
  gemini_key: "geminiKey", gemini_model: "geminiModel", gemini_lite_model: "geminiLiteModel", gemini_image_model: "geminiImageModel",
  claude_key: "apiKey", anthropic_key: "apiKey", claude_model: "model",
  openrouter_key: "openrouterKey", openrouter_model: "openrouterModel",
  groq_key: "groqKey", groq_model: "groqModel", mistral_key: "mistralKey", mistral_model: "mistralModel",
  openai_key: "openaiKey", openai_image_model: "openaiImageModel", cloudflare_image_model: "cfImageModel",
  relay_url: "relayUrl", relay_key: "relayKey", relay_password: "relayKey",
};
const ORDER = { groq: "groq", mistral: "mistral", gemini_lite: "geminiLite", geminilite: "geminiLite", gemini: "gemini", gemini_flash: "gemini", openrouter: "openrouter", claude: "claude", anthropic: "claude" };

export function applyKeysText(txt) {
  const pairs = {};
  try {
    const j = JSON.parse(txt);
    const flat = (o, pre = "") => Object.entries(o).forEach(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? flat(v, pre + k + "_") : (pairs[(pre + k).toLowerCase()] = String(v))));
    flat(j);
  } catch {
    for (let l of String(txt).split(/\r?\n/)) {
      l = l.trim(); if (!l || l.startsWith("#")) continue;
      const m = l.match(/^([A-Za-z_]+)\s*[=:]\s*(.*)$/);
      if (m) pairs[m[1].toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  }
  const patch = {}, done = [];
  for (const [k, f] of Object.entries(FIELDS)) {
    let v = pairs[k]; if (v == null) continue; v = v.trim();
    if (!v || /^paste|^your|placeholder|^x+$/i.test(v)) continue;
    if (/Key$/.test(f)) v = v.replace(/\s+/g, "");
    patch[f] = v; done.push(k);
  }
  if (pairs.order) {
    const ids = [...new Set(pairs.order.split(/[,>\s]+/).map((x) => ORDER[x.toLowerCase().replace(/-/g, "_")]).filter(Boolean))];
    if (ids.length) { patch.chain = [...ids.map((id) => ({ id, on: true })), ...Object.values(ORDER).filter((id, i, a) => a.indexOf(id) === i && !ids.includes(id)).map((id) => ({ id, on: false }))]; done.push("order"); }
  }
  if (Object.keys(patch).length) store.setSettings(patch);
  return done;
}
