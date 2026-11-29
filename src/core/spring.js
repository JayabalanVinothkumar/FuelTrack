// Spring physics. All interactive motion in the app runs through here,
// so gestures can hand their velocity straight into the animation.

export const SPRINGS = {
  default: { stiffness: 260, damping: 26, mass: 1 },
  bouncy: { stiffness: 380, damping: 19, mass: 1 },
  gentle: { stiffness: 140, damping: 22, mass: 1 },
  snappy: { stiffness: 520, damping: 38, mass: 1 },
};

/**
 * Animate one or many numeric values with a damped spring.
 * spring({ from: {x:0}, to: {x:100}, velocity: {x: 800}, config, onUpdate, onRest })
 * Returns { stop(), promise }.
 */
export function spring({ from, to, velocity = {}, config = SPRINGS.default, onUpdate, onRest, precision = 0.01 }) {
  const keys = Object.keys(to);
  const x = {}, v = {};
  for (const k of keys) { x[k] = from[k] ?? to[k]; v[k] = velocity[k] || 0; }
  const { stiffness: K, damping: C, mass: M = 1 } = config;
  let raf = 0, last = performance.now(), stopped = false, resolve;
  const promise = new Promise((r) => (resolve = r));

  function step(now) {
    if (stopped) return;
    let dt = Math.min(0.064, (now - last) / 1000);
    last = now;
    // sub-step for stability with stiff springs
    const n = Math.ceil(dt / 0.008);
    dt /= n;
    let resting = true;
    for (let i = 0; i < n; i++) {
      for (const k of keys) {
        const a = (-K * (x[k] - to[k]) - C * v[k]) / M;
        v[k] += a * dt;
        x[k] += v[k] * dt;
      }
    }
    for (const k of keys) if (Math.abs(v[k]) > precision * 10 || Math.abs(x[k] - to[k]) > precision) resting = false;
    if (resting) {
      for (const k of keys) x[k] = to[k];
      onUpdate && onUpdate({ ...x });
      onRest && onRest();
      resolve();
      return;
    }
    onUpdate && onUpdate({ ...x });
    raf = requestAnimationFrame(step);
  }
  raf = requestAnimationFrame(step);
  return {
    stop() { stopped = true; cancelAnimationFrame(raf); resolve(); return { ...x }; },
    get value() { return { ...x }; },
    get velocity() { return { ...v }; },
    promise,
  };
}

/** Rubber-band resistance for over-scroll (iOS-like). */
export function rubber(offset, dimension, c = 0.55) {
  const s = Math.sign(offset), o = Math.abs(offset);
  return s * (1 - 1 / ((o * c) / dimension + 1)) * dimension;
}

/** Press feedback: squash a pressable element with a bouncy spring. */
export function pressable(el, { scale = 0.94 } = {}) {
  let anim;
  const set = (s) => (el.style.transform = `scale(${s})`);
  const down = () => { anim?.stop(); anim = spring({ from: { s: currentScale(el) }, to: { s: scale }, config: SPRINGS.snappy, onUpdate: ({ s }) => set(s) }); };
  const up = () => { anim?.stop(); anim = spring({ from: { s: currentScale(el) }, to: { s: 1 }, config: SPRINGS.bouncy, onUpdate: ({ s }) => set(s) }); };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("pointerleave", up);
}
function currentScale(el) {
  const m = /scale\(([\d.]+)\)/.exec(el.style.transform || "");
  return m ? +m[1] : 1;
}
