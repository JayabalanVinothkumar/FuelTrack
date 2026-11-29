// Tiny DOM helpers + a hand-tuned line icon set (1.7px strokes, rounded).
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const I = (d, extra = "") => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const ICON = {
  grid: I('<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>'),
  thread: I('<path d="M5 6.5h14M5 12h10M5 17.5h7"/>'),
  camera: I('<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.7l1.2-1.6c.3-.4.8-.6 1.3-.6h2.6c.5 0 1 .2 1.3.6L15.8 6h1.7A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.4" r="3.4"/>'),
  barcode: I('<path d="M4 7V5.5A1.5 1.5 0 0 1 5.5 4H7M17 4h1.5A1.5 1.5 0 0 1 20 5.5V7M20 17v1.5a1.5 1.5 0 0 1-1.5 1.5H17M7 20H5.5A1.5 1.5 0 0 1 4 18.5V17M8 8.5v7M11 8.5v7M13.5 8.5v7M16 8.5v7"/>'),
  up: I('<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/>', 'stroke-width="2.2"'),
  stop: I('<rect x="7.5" y="7.5" width="9" height="9" rx="2" fill="currentColor"/>'),
  gear: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  close: I('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  back: I('<path d="M14.5 5.5 8 12l6.5 6.5"/>'),
  sparkle: I('<path d="M12 3.5l1.6 4.9 4.9 1.6-4.9 1.6L12 16.5l-1.6-4.9L5.5 10l4.9-1.6zM18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>'),
  trash: I('<path d="M5 7h14M10 7V5.5A1.5 1.5 0 0 1 11.5 4h1A1.5 1.5 0 0 1 14 5.5V7M7 7l.8 11.2A2 2 0 0 0 9.8 20h4.4a2 2 0 0 0 2-1.8L17 7"/>'),
  plus: I('<path d="M12 5.5v13M5.5 12h13"/>', 'stroke-width="2"'),
  download: I('<path d="M12 4.5v10M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>'),
  copy: I('<rect x="8" y="8" width="11" height="11" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>'),
  edit: I('<path d="M5 19h4L19 9l-4-4L5 15z"/>'),
  photo: I('<rect x="4" y="5" width="16" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 4.5-4.5 3 3L15 13l4 4"/>'),
};
export const icon = (name) => { const s = document.createElement("span"); s.style.display = "contents"; s.innerHTML = ICON[name]; return s.firstChild; };

let toastT;
export function toast(text, ms = 2200) {
  document.querySelector(".toast")?.remove();
  const t = h("div", { class: "toast glass" }, text);
  document.body.append(t);
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.style.transition = "opacity .3s, transform .3s"; t.style.opacity = 0; t.style.transform = "translate(-50%,-8px)"; setTimeout(() => t.remove(), 320); }, ms);
}

/** Let glass sheen follow the pointer (and device tilt when available). */
export function liveGlass() {
  const set = (x, y) => document.documentElement.style.setProperty("--mx", x + "%") || document.documentElement.style.setProperty("--my", y + "%");
  addEventListener("pointermove", (e) => set((e.clientX / innerWidth) * 100, (e.clientY / innerHeight) * 60), { passive: true });
  addEventListener("deviceorientation", (e) => { if (e.gamma != null) set(50 + e.gamma * 1.6, 20 + (e.beta - 45) * 0.8); }, { passive: true });
}
