// The "flock": shared-element transition between thread cards and the grid.
// Each dish tile becomes a flyer that travels from its card slot to its grid cell along a gentle arc,
// with a per-tile delay so they land like a flock. Progress P is scrubbable by a pinch and then
// released into a bouncy spring (P can overshoot past 1, which makes tiles settle with a bounce).
import { cloneTile } from "./tile.js";
import { spring, SPRINGS } from "../core/spring.js";
import { clamp } from "../core/util.js";

const flyLayer = () => document.getElementById("flyers");

/**
 * pairs: [{ a: tileInThread, b: tileInGrid }]
 * threadLayer / gridLayer: elements faded around the flyers
 * cascade: grid tiles without a partner (fade/scale in by distance from origin)
 * origin: {x,y} gesture point
 */
export function flock({ pairs, threadLayer, gridLayer, cascade = [], origin }) {
  const layer = flyLayer();
  const ox = origin?.x ?? innerWidth / 2, oy = origin?.y ?? innerHeight / 2;
  const flyers = pairs.map(({ a, b }, i) => {
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const f = cloneTile(a);
    f.style.width = ra.width + "px"; f.style.height = ra.height + "px";
    layer.append(f);
    a.style.visibility = "hidden"; b.style.visibility = "hidden";
    const n = pairs.length;
    return {
      f, a, b, ra, rb,
      delay: n > 1 ? (i / (n - 1)) * 0.22 : 0,                    // staggered departures
      arc: 30 + 40 * ((i * 37) % 7) / 7,                          // each tile takes its own arc
      rot: (i % 2 ? 1 : -1) * (3 + (i % 3) * 2),
      radA: parseFloat(getComputedStyle(a).borderRadius) || 20, radB: parseFloat(getComputedStyle(b).borderRadius) || 22,
    };
  });
  // cascade: distance from the gesture origin decides when each grid tile appears
  const maxD = Math.hypot(innerWidth, innerHeight);
  const casc = cascade.map((t) => { const r = t.getBoundingClientRect(); return { t, d: Math.hypot(r.left + r.width / 2 - ox, r.top + r.height / 2 - oy) / maxD }; });

  let P = 0, anim = null;
  function set(p) {
    P = p;
    const q = clamp(p, 0, 1);
    // thread recedes into the page; grid surfaces from behind
    threadLayer.style.opacity = String(clamp(1 - q * 1.6, 0, 1));
    threadLayer.style.transform = `scale(${1 - 0.07 * q})`;
    threadLayer.style.filter = q > 0.01 ? `blur(${q * 8}px)` : "";
    threadLayer.style.pointerEvents = q > 0.5 ? "none" : "";
    gridLayer.style.opacity = String(clamp(q * 1.4 - 0.15, 0, 1));
    gridLayer.style.transform = `scale(${1.05 - 0.05 * q})`;
    gridLayer.style.pointerEvents = q > 0.5 ? "" : "none";
    for (const c of casc) {
      const k = clamp((p - 0.15 - c.d * 0.5) / 0.45, 0, 1.2);
      c.t.style.opacity = String(clamp(k, 0, 1));
      c.t.style.transform = `scale(${0.72 + 0.28 * k}) translateY(${(1 - Math.min(k, 1)) * 14}px)`;
    }
    for (const fl of flyers) {
      const k = (p - fl.delay) / (1 - fl.delay);                    // may exceed 1 (overshoot) or go below 0
      const kk = Math.max(0, k);
      const x = fl.ra.left + (fl.rb.left - fl.ra.left) * kk;
      const y = fl.ra.top + (fl.rb.top - fl.ra.top) * kk - Math.sin(Math.PI * clamp(kk, 0, 1)) * fl.arc;
      const sx = (fl.ra.width + (fl.rb.width - fl.ra.width) * kk) / fl.ra.width;
      const sy = (fl.ra.height + (fl.rb.height - fl.ra.height) * kk) / fl.ra.height;
      const r = Math.sin(Math.PI * clamp(kk, 0, 1)) * fl.rot;
      fl.f.style.transform = `translate(${x}px, ${y}px) rotate(${r}deg) scale(${sx}, ${sy})`;
      fl.f.style.borderRadius = (fl.radA + (fl.radB - fl.radA) * clamp(kk, 0, 1)) / ((sx + sy) / 2) + "px";
      fl.f.style.boxShadow = `0 ${10 + 30 * Math.sin(Math.PI * clamp(kk, 0, 1))}px ${20 + 40 * Math.sin(Math.PI * clamp(kk, 0, 1))}px -18px rgba(30,20,10,.45)`;
    }
  }
  set(0);

  function cleanup(atGrid) {
    for (const fl of flyers) { fl.f.remove(); fl.a.style.visibility = ""; fl.b.style.visibility = ""; }
    for (const c of casc) { c.t.style.opacity = ""; c.t.style.transform = ""; }
    for (const l of [threadLayer, gridLayer]) { l.style.transform = ""; l.style.filter = ""; l.style.opacity = ""; l.style.pointerEvents = ""; }
    threadLayer.style.visibility = atGrid ? "hidden" : "";
    gridLayer.style.visibility = atGrid ? "" : "hidden";
  }

  return {
    get progress() { return P; },
    set,
    /** Release toward 1 (grid) or 0 (thread). */
    finish(target, velocity = 0) {
      anim?.stop();
      threadLayer.style.visibility = ""; gridLayer.style.visibility = "";
      anim = spring({ from: { p: P }, to: { p: target }, velocity: { p: velocity }, config: target ? { stiffness: 190, damping: 17 } : { stiffness: 230, damping: 21 }, onUpdate: ({ p }) => set(p) });
      return anim.promise.then(() => cleanup(target === 1));
    },
  };
}
