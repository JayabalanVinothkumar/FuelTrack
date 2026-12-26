// Top bar: grid button, split-flap date pill, and the fuel gauge (kcal left incl. exercise) that opens the day sheet.
import { h, icon } from "./dom.js";
import * as store from "../core/store.js";
import { on } from "../core/bus.js";
import { dayTitle, daySub, r0 } from "../core/util.js";
import { spring, SPRINGS, pressable } from "../core/spring.js";
import { energy } from "../core/life.js";

/** the main screen the person came from: the tiffin design or the older Plate */
const home = () => { try { return sessionStorage.getItem("home") === "plate.html" ? "plate.html" : ""; } catch { return ""; } };
export function createHeader(root, { onGrid, onGauge, onToday }) {
  const gridBtn = h("button", { class: "glass glass-btn", "aria-label": "All meals", onclick: onGrid }, icon("grid"));
  const flip = h("div", { class: "flip" }, h("div", { class: "t" }), h("div", { class: "s" }));
  const pill = h("button", { class: "glass datepill", onclick: onToday }, flip);
  const R = 12, C = 2 * Math.PI * R;
  const ring = h("span", { html: `<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".12" stroke-width="3.2"/><circle class="arc" cx="15" cy="15" r="${R}" fill="none" stroke="var(--good)" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="0 ${C}"/></svg>` }).firstChild;
  const val = h("div", {}, h("div", { class: "v num" }), h("div", { class: "u" }, "kcal left"));
  const gauge = h("button", { class: "glass gauge", "aria-label": "Today's totals" }, ring, val);
  const back = h("a", { class: "glass glass-btn back", href: "../" + home(), "aria-label": "Back to FuelTrack", html: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>' });
  const bar = h("div", { class: "topbar" }, back, gridBtn, pill, gauge);
  root.append(bar);
  [back, gridBtn, pill, gauge].forEach((b) => pressable(b));

  let date = null, shown = { left: 0, frac: 0 }, anim;
  function setDate(d, dir = 0) {
    const t = flip.querySelector(".t"), s = flip.querySelector(".s");
    if (!dir || !date) { t.textContent = dayTitle(d); s.textContent = daySub(d); date = d; refresh(false); return; }
    date = d;
    // split-flap: old label tips away, new one swings in from the direction of travel
    spring({ from: { k: 0 }, to: { k: 1 }, config: SPRINGS.snappy, onUpdate: ({ k }) => {
      flip.style.transform = `translateX(${-dir * 26 * k}px) rotateY(${dir * 70 * k}deg)`; flip.style.opacity = 1 - k; flip.style.filter = `blur(${k * 4}px)`;
    } }).promise.then(() => {
      t.textContent = dayTitle(d); s.textContent = daySub(d);
      spring({ from: { k: 1 }, to: { k: 0 }, config: SPRINGS.bouncy, onUpdate: ({ k }) => {
        flip.style.transform = `translateX(${dir * 26 * k}px) rotateY(${-dir * 70 * k}deg)`; flip.style.opacity = 1 - Math.min(1, k); flip.style.filter = `blur(${Math.max(0, k) * 4}px)`;
      } });
    });
    refresh(true);
  }

  function refresh(animate = true) {
    if (!date) return;
    const en = energy(date);
    const left = en.left, frac = Math.min(1, en.food / Math.max(1, en.budget));
    const arc = ring.querySelector(".arc");
    arc.style.stroke = left < 0 ? "var(--over)" : frac > 0.85 ? "var(--carbs)" : "var(--good)";
    val.querySelector(".u").textContent = left < 0 ? "kcal over" : "kcal left";
    const to = { left: Math.abs(left), frac };
    const draw = (v) => { val.querySelector(".v").textContent = r0(v.left).toLocaleString(); arc.setAttribute("stroke-dasharray", `${Math.max(0.001, v.frac * C)} ${C}`); shown = v; };
    anim?.stop();
    if (!animate) return draw(to);
    anim = spring({ from: shown, to, config: SPRINGS.gentle, onUpdate: draw });
  }

  gauge.addEventListener("click", () => onGauge?.());

  on("entries", ({ date: d }) => { if (d === date) refresh(true); });
  on("kv", (k) => { if (k === "goals" || k === "day:" + date) refresh(true); });

  return { setDate, refresh, el: bar, closePanel: () => {} };
}
