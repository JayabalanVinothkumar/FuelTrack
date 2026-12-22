// Tiny pub/sub used to decouple data changes from views.
const subs = new Map();
export function on(evt, fn) {
  if (!subs.has(evt)) subs.set(evt, new Set());
  subs.get(evt).add(fn);
  return () => subs.get(evt).delete(fn);
}
export function emit(evt, payload) {
  for (const fn of subs.get(evt) || []) {
    try { fn(payload); } catch (e) { console.error(evt, e); }
  }
}
