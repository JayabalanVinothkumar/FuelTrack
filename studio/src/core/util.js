// Small shared helpers: dates, ids, numbers.
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function iso(d = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}
export const today = () => iso(new Date());
export function addDays(ds, n) {
  const d = new Date(ds + "T12:00");
  d.setDate(d.getDate() + n);
  return iso(d);
}
export function dayTitle(ds) {
  const t = today();
  if (ds === t) return "Today";
  if (ds === addDays(t, -1)) return "Yesterday";
  if (ds === addDays(t, 1)) return "Tomorrow";
  return new Date(ds + "T12:00").toLocaleDateString(undefined, { weekday: "long" });
}
export const daySub = (ds) => new Date(ds + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "long" });
export const shortDay = (ds) => new Date(ds + "T12:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

export function mealFor(date = new Date()) {
  const h = date.getHours();
  return h < 11 ? "Breakfast" : h < 15 ? "Lunch" : h < 17 ? "Snacks" : h < 22 ? "Dinner" : "Snacks";
}
export const MEALS = ["Breakfast", "Lunch", "Snacks", "Dinner"];

export const r0 = (n) => Math.round(n || 0);
export const r1 = (n) => Math.round((n || 0) * 10) / 10;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function fmtAmount(amount, unit) {
  if (!amount) return "";
  return `${r0(amount)} ${unit === "ml" ? "ml" : "g"}`;
}
export const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
