// Streaming chat with tool calling across providers, plus an ordered fail-over chain.
// Normalised messages:
//   {role:"user", text, image?: "data:image/jpeg;base64,..."}
//   {role:"assistant", text, toolCalls?: [{id,name,args}]}
//   {role:"tool", toolCallId, name, result}
// streamChat() yields: {type:"text", delta} | {type:"tool_call", id, name, args} | {type:"done", via}
import { settings, setSettings } from "../core/store.js";

export const PROVIDERS = {
  geminiLite: { name: "Gemini Flash-Lite", kind: "gemini", keyField: "geminiKey", modelField: "geminiLiteModel", def: "gemini-flash-lite-latest", hint: "AIza…", get: "aistudio.google.com → Get API key (free)" },
  gemini:     { name: "Gemini Flash", kind: "gemini", keyField: "geminiKey", modelField: "geminiModel", def: "gemini-flash-latest", hint: "AIza…", get: "same key as Flash-Lite" },
  groq:       { name: "Groq", kind: "openai", keyField: "groqKey", modelField: "groqModel", def: "qwen/qwen3.6-27b", relay: "groq", hint: "gsk_…", get: "console.groq.com → API Keys (free) · needs relay" },
  mistral:    { name: "Mistral", kind: "openai", keyField: "mistralKey", modelField: "mistralModel", def: "mistral-small-latest", relay: "mistral", strImg: true, hint: "", get: "console.mistral.ai → API keys (free) · needs relay" },
  openrouter: { name: "OpenRouter", kind: "openai", keyField: "openrouterKey", modelField: "openrouterModel", def: "openrouter/free", base: "https://openrouter.ai/api/v1", hint: "sk-or-v1-…", get: "openrouter.ai → Keys" },
  claude:     { name: "Claude", kind: "claude", keyField: "apiKey", modelField: "model", def: "claude-sonnet-5-5", hint: "sk-ant-…", get: "platform.claude.com → API keys (paid)" },
};
export const DEFAULT_CHAIN = ["geminiLite", "groq", "mistral", "gemini", "openrouter", "claude"];

export function chain() {
  const s = settings();
  let c = Array.isArray(s.chain) && s.chain.length ? s.chain.filter((x) => PROVIDERS[x.id]) : DEFAULT_CHAIN.map((id) => ({ id, on: true }));
  for (const id of DEFAULT_CHAIN) if (!c.some((x) => x.id === id)) c.push({ id, on: true });
  return c;
}
export const setChain = (c) => setSettings({ chain: c });
const key = (id) => settings()[PROVIDERS[id].keyField] || "";
const model = (id) => settings()[PROVIDERS[id].modelField] || PROVIDERS[id].def;
const relay = () => (settings().relayUrl || "").trim().replace(/\/+$/, "");
const relayHdr = () => (settings().relayKey ? { "x-relay-key": settings().relayKey } : {});

const COOL = {};
export function status(id) {
  const p = PROVIDERS[id];
  if (!key(id)) return { ok: false, txt: "no key" };
  if (p.relay && !relay()) return { ok: false, txt: "needs relay" };
  const c = COOL[id];
  if (c && c.until > Date.now()) return { ok: false, cool: true, txt: c.why };
  return { ok: true, txt: "ready" };
}
export const anyReady = () => chain().some((c) => c.on && status(c.id).ok);
export const clearCooldowns = () => { for (const k in COOL) delete COOL[k]; };

function httpErr(status, msg) { const e = new Error(msg); e.status = status; return e; }
function cool(id, e) {
  const st = e.status;
  const [sec, why] = st === 429 ? [90, "busy (limit)"] : st === 401 || st === 403 ? [600, "key rejected"] : st === 404 ? [600, "model not found"] : [30, "unavailable"];
  COOL[id] = { until: Date.now() + sec * 1000, why };
}
async function errText(res) {
  const t = await res.text();
  try { const j = JSON.parse(t); return (j.error?.message || j.message || t).slice(0, 200); } catch { return t.slice(0, 200); }
}

// ---- SSE reader ----
async function* sse(res, signal) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    if (signal?.aborted) { reader.cancel(); return; }
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (line.startsWith("data:")) {
        const data = line.slice(5).trim();
        if (data === "[DONE]") return;
        try { yield JSON.parse(data); } catch {}
      }
    }
  }
}

// ---- Gemini ----
function toGemini(system, messages, tools) {
  const contents = [];
  for (const m of messages) {
    if (m.role === "user") {
      const parts = [];
      if (m.image) parts.push({ inline_data: { mime_type: "image/jpeg", data: m.image.split(",")[1] } });
      parts.push({ text: m.text || " " });
      contents.push({ role: "user", parts });
    } else if (m.role === "assistant") {
      const parts = [];
      if (m.text) parts.push({ text: m.text });
      for (const tc of m.toolCalls || []) parts.push({ functionCall: { name: tc.name, args: tc.args }, ...(tc.sig ? { thoughtSignature: tc.sig } : {}) });
      if (parts.length) contents.push({ role: "model", parts });
    } else if (m.role === "tool") {
      const part = { functionResponse: { name: m.name, response: { result: m.result } } };
      const last = contents[contents.length - 1];
      if (last && last.role === "user" && last.parts.every((p) => p.functionResponse)) last.parts.push(part);
      else contents.push({ role: "user", parts: [part] });
    }
  }
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents,
    tools: tools.length ? [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })) }] : undefined,
    generationConfig: { temperature: 0.6 },
  };
}
async function* streamGemini(id, req, signal) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model(id))}:streamGenerateContent?alt=sse`;
  const res = await fetch(url, { method: "POST", signal, headers: { "content-type": "application/json", "x-goog-api-key": key(id) }, body: JSON.stringify(toGemini(req.system, req.messages, req.tools)) });
  if (!res.ok) throw httpErr(res.status, await errText(res));
  let n = 0;
  for await (const ev of sse(res, signal)) {
    for (const part of ev.candidates?.[0]?.content?.parts || []) {
      if (part.thought) continue;
      if (part.text) yield { type: "text", delta: part.text };
      if (part.functionCall) yield { type: "tool_call", id: "g" + n++ + Date.now(), name: part.functionCall.name, args: part.functionCall.args || {}, sig: part.thoughtSignature };
    }
  }
}

// ---- Claude ----
function toClaude(system, messages, tools) {
  const out = [];
  for (const m of messages) {
    if (m.role === "user") {
      const content = [];
      if (m.image) content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: m.image.split(",")[1] } });
      content.push({ type: "text", text: m.text || " " });
      out.push({ role: "user", content });
    } else if (m.role === "assistant") {
      const content = [];
      if (m.text) content.push({ type: "text", text: m.text });
      for (const tc of m.toolCalls || []) content.push({ type: "tool_use", id: tc.id, name: tc.name, input: tc.args });
      if (content.length) out.push({ role: "assistant", content });
    } else if (m.role === "tool") {
      const block = { type: "tool_result", tool_use_id: m.toolCallId, content: JSON.stringify(m.result) };
      const last = out[out.length - 1];
      if (last && last.role === "user" && last.content.every((c) => c.type === "tool_result")) last.content.push(block);
      else out.push({ role: "user", content: [block] });
    }
  }
  return { system, messages: out, tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })) };
}
async function* streamClaude(id, req, signal) {
  const body = { model: model(id), max_tokens: 1500, stream: true, ...toClaude(req.system, req.messages, req.tools) };
  const res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal, headers: { "content-type": "application/json", "x-api-key": key(id), "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, body: JSON.stringify(body) });
  if (!res.ok) throw httpErr(res.status, await errText(res));
  const blocks = {};
  for await (const ev of sse(res, signal)) {
    if (ev.type === "content_block_start" && ev.content_block.type === "tool_use") blocks[ev.index] = { id: ev.content_block.id, name: ev.content_block.name, json: "" };
    else if (ev.type === "content_block_delta") {
      if (ev.delta.type === "text_delta") yield { type: "text", delta: ev.delta.text };
      else if (ev.delta.type === "input_json_delta" && blocks[ev.index]) blocks[ev.index].json += ev.delta.partial_json;
    } else if (ev.type === "content_block_stop" && blocks[ev.index]) {
      const b = blocks[ev.index]; let args = {};
      try { args = b.json ? JSON.parse(b.json) : {}; } catch {}
      yield { type: "tool_call", id: b.id, name: b.name, args };
      delete blocks[ev.index];
    } else if (ev.type === "error") throw httpErr(529, ev.error?.message || "overloaded");
  }
}

// ---- OpenAI-compatible (OpenRouter direct; Groq / Mistral via relay) ----
function toOpenAI(system, messages, tools, strImg) {
  const out = [{ role: "system", content: system }];
  for (const m of messages) {
    if (m.role === "user") {
      out.push(m.image ? { role: "user", content: [{ type: "text", text: m.text || " " }, { type: "image_url", image_url: strImg ? m.image : { url: m.image } }] } : { role: "user", content: m.text || " " });
    } else if (m.role === "assistant") {
      const msg = { role: "assistant", content: m.text || "" };
      if (m.toolCalls?.length) msg.tool_calls = m.toolCalls.map((tc) => ({ id: tc.id, type: "function", function: { name: tc.name, arguments: JSON.stringify(tc.args) } }));
      out.push(msg);
    } else if (m.role === "tool") out.push({ role: "tool", tool_call_id: m.toolCallId, content: JSON.stringify(m.result) });
  }
  return { messages: out, tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } })) };
}
async function* streamOpenAI(id, req, signal) {
  const p = PROVIDERS[id];
  const url = p.relay ? `${relay()}/v1/${p.relay}/chat/completions` : `${p.base}/chat/completions`;
  const body = { model: model(id), stream: true, temperature: 0.6, max_tokens: 1500, ...toOpenAI(req.system, req.messages, req.tools, p.strImg) };
  if (id === "groq") body.reasoning_format = "hidden";
  const headers = { "content-type": "application/json", authorization: "Bearer " + key(id), ...(p.relay ? relayHdr() : {}), ...(id === "openrouter" ? { "HTTP-Referer": location.origin, "X-Title": "FuelTrack" } : {}) };
  let res = await fetch(url, { method: "POST", signal, headers, body: JSON.stringify(body) });
  if (res.status === 400 && body.reasoning_format) { delete body.reasoning_format; res = await fetch(url, { method: "POST", signal, headers, body: JSON.stringify(body) }); }
  if (!res.ok) throw httpErr(res.status, await errText(res));
  const calls = {};
  let inThink = false;
  for await (const ev of sse(res, signal)) {
    if (ev.error) throw httpErr(502, ev.error.message || "error");
    const d = ev.choices?.[0]?.delta || {};
    if (d.content) {
      let t = d.content;
      // strip <think>…</think> if a model streams its reasoning inline
      if (t.includes("<think>")) { inThink = true; t = t.split("<think>")[0]; }
      if (inThink) { if (d.content.includes("</think>")) { inThink = false; t = d.content.split("</think>").pop(); } else t = ""; }
      if (t) yield { type: "text", delta: t };
    }
    for (const tc of d.tool_calls || []) {
      const c = (calls[tc.index] ||= { id: tc.id, name: "", json: "" });
      if (tc.id) c.id = tc.id;
      if (tc.function?.name) c.name += tc.function.name;
      if (tc.function?.arguments) c.json += tc.function.arguments;
    }
  }
  for (const c of Object.values(calls)) {
    let args = {}; try { args = c.json ? JSON.parse(c.json) : {}; } catch {}
    yield { type: "tool_call", id: c.id || "o" + Math.random(), name: c.name, args };
  }
}

const STREAMERS = { gemini: streamGemini, claude: streamClaude, openai: streamOpenAI };

/**
 * Stream one assistant turn through the first available provider.
 * Fails over to the next provider only if nothing has been emitted yet.
 */
export async function* streamChat(req, { signal, onSkip } = {}) {
  if (!navigator.onLine) throw new Error("offline");
  const tried = [];
  for (const { id, on } of chain()) {
    if (!on) continue;
    const st = status(id);
    if (!st.ok) { if (st.cool) tried.push(`${PROVIDERS[id].name}: ${st.txt}`); continue; }
    let emitted = false;
    try {
      const timer = new AbortController();
      const to = setTimeout(() => timer.abort(), 30000);
      signal?.addEventListener("abort", () => timer.abort());
      for await (const ev of STREAMERS[PROVIDERS[id].kind](id, req, timer.signal)) {
        emitted = true; clearTimeout(to);
        yield ev;
      }
      clearTimeout(to);
      delete COOL[id];
      yield { type: "done", via: PROVIDERS[id].name, tried };
      return;
    } catch (e) {
      if (signal?.aborted) throw e;
      if (emitted) throw e; // can't silently switch mid-answer
      if (e.name === "AbortError") e.status = 0;
      cool(id, e);
      tried.push(`${PROVIDERS[id].name}: ${COOL[id].why}`);
      onSkip?.(PROVIDERS[id].name, e);
    }
  }
  const err = new Error(tried.length ? "All AI services are busy: " + tried.join(" · ") : "no-provider");
  err.tried = tried;
  throw err;
}

export const providerModel = model;
export const providerKey = key;
