// Springs, flights and rolling numbers. Every spring runs on one clock, which stops when nothing moves.
export const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;

const live = new Set();
let raf = 0, last = 0;
function tick(t) {
  const dt = Math.min(0.04, Math.max(0.001, (t - last) / 1000));
  last = t;
  for (const s of [...live]) s.step(dt);
  raf = live.size ? requestAnimationFrame(tick) : 0;
}
/** A value that chases its target. `time` is roughly how long one swing takes, `bounce` 0 = none, 1 = never stops. */
export class Spring {
  constructor(value, onChange, { time = 0.4, bounce = 0.3 } = {}) {
    this.v = this.target = value; this.speed = 0; this.on = onChange;
    this.k = (2 * Math.PI / time) ** 2; this.c = 2 * (1 - bounce) * (2 * Math.PI / time);
  }
  to(target, speed) {
    this.target = target;
    if (speed != null) this.speed = speed;
    if (RM) { this.v = target; this.speed = 0; this.on(this.v); return this; }
    live.add(this);
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    return this;
  }
  jump(v) { this.v = this.target = v; this.speed = 0; live.delete(this); this.on(v); return this; }
  kick(speed) { return this.to(this.target, this.speed + speed); }
  step(dt) {
    const n = Math.ceil(dt / 0.004), h = dt / n;
    for (let i = 0; i < n; i++) { this.speed += (this.k * (this.target - this.v) - this.c * this.speed) * h; this.v += this.speed * h; }
    if (Math.abs(this.speed) < 0.01 && Math.abs(this.v - this.target) < 0.001) { this.v = this.target; this.speed = 0; live.delete(this); }
    this.on(this.v);
  }
}

/** Throw a copy of a picture from one place to another in an arc. Resolves when it lands. */
export function toss(node, from, to, { spin = 200, lift = 90, ms = 460, delay = 0 } = {}) {
  if (!from || !to || RM) return Promise.resolve();
  const el = document.createElement("div");
  el.className = "tossed"; el.setAttribute("aria-hidden", "true");
  el.append(node);
  Object.assign(el.style, { left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px" });
  document.body.append(el);
  const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - from.height / 2;
  const end = Math.min(1, to.width / from.width), N = 18, frames = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, up = 4 * lift * t * (1 - t);
    frames.push({ transform: `translate(${dx * t}px, ${dy * t - up}px) rotate(${spin * t}deg) scale(${1 + 0.12 * Math.sin(Math.PI * t) + (end - 1) * t * t})` });
  }
  return el.animate(frames, { duration: ms, delay, easing: "cubic-bezier(.35,.1,.6,1)", fill: "both" }).finished.catch(() => {}).then(() => el.remove());
}

/** A number whose digits turn like a counter. Digits that stay the same do not move. */
export class Roll {
  constructor(el) { this.el = el; this.cells = []; this.text = ""; el.classList.add("roll"); }
  set(text) {
    text = String(text);
    if (text === this.text) return;
    const first = !this.text, old = this.cells;
    this.text = text;
    this.el.setAttribute("aria-label", text); this.el.setAttribute("role", "text");
    // match from the right, so that the ones stay the ones
    this.cells = [...text].map((ch, i) => {
      const digit = ch >= "0" && ch <= "9";
      let c = old[old.length - (text.length - i)];
      if (!c || c.digit !== digit) {
        const el = document.createElement("span"); el.setAttribute("aria-hidden", "true");
        c = { el, digit };
        if (digit) { el.className = "dg"; el.innerHTML = "<i>" + [..."0123456789"].map((d) => `<b>${d}</b>`).join("") + "</i>"; if (!first) el.firstChild.style.transform = "translateY(0)"; }
        else el.className = "ch";
      }
      if (digit) c.el.style.setProperty("--wait", (text.length - 1 - i) * 35 + "ms");
      return c;
    });
    this.el.replaceChildren(...this.cells.map((c) => c.el));
    void this.el.offsetWidth;
    // each digit takes its own width, because a 1 is much narrower than an 8
    const em = parseFloat(getComputedStyle(this.el).fontSize) || 16;
    this.cells.forEach((c, i) => { if (c.digit) { const w = c.el.firstChild.children[+text[i]].offsetWidth; c.el.style.width = w ? `${(w / em).toFixed(3)}em` : ""; } });
    this.cells.forEach((c, i) => {
      if (!c.digit) c.el.textContent = text[i];
      else { if (first) c.el.firstChild.style.transition = "none"; c.el.firstChild.style.transform = `translateY(${-text[i] * 10}%)`; if (first) { void c.el.offsetWidth; c.el.firstChild.style.transition = ""; } }
    });
  }
}
