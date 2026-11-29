// Top bar: grid button, split-flap date pill, and the fuel gauge (kcal left) that expands into macros.
import { h, icon } from "./dom.js";
import * as store from "../core/store.js";
import { on } from "../core/bus.js";
import { dayTitle, daySub, r0 } from "../core/util.js";
import { spring, SPRINGS, pressable } from "../core/spring.js";

export function createHeader(root, { onGrid, onSettings, onToday }) {
  const gridBtn = h("button", { class: "glass glass-btn", "aria-label": "All meals", onclick: onGrid }, icon("grid"));
  const flip = h("div", { class: "flip" }, h("div", { class: "t" }), h("div", { class: "s" }));
  const pill = h("button", { class: "glass datepill", onclick: onToday }, flip);
  const R = 12, C = 2 * Math.PI * R;
  const ring = h("span", { html: `<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".12" stroke-width="3.2"/><circle class="arc" cx="15" cy="15" r="${R}" fill="none" stroke="var(--good)" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="0 ${C}"/></svg>` }).firstChild;
  const val = h("div", {}, h("div", { class: "v num" }), h("div", { class: "u" }, "kcal left"));
  const gauge = h("button", { class: "glass gauge", "aria-label": "Today's totals" }, ring, val);
  const bar = h("div", { class: "topbar" }, gridBtn, pill, gauge);
  root.append(bar);
  [gridBtn, pill, gauge].forEach((b) => pressable(b));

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
    const t = store.totals(date), g = store.goals();
    const left = g.kcal - t.kcal, frac = Math.min(1, t.kcal / g.kcal);
    const arc = ring.querySelector(".arc");
    arc.style.stroke = left < 0 ? "var(--over)" : frac > 0.85 ? "var(--carbs)" : "var(--good)";
    val.querySelector(".u").textContent = left < 0 ? "kcal over" : "kcal left";
    const to = { left: Math.abs(left), frac };
    const draw = (v) => { val.querySelector(".v").textContent = r0(v.left).toLocaleString(); arc.setAttribute("stroke-dasharray", `${Math.max(0.001, v.frac * C)} ${C}`); shown = v; };
    anim?.stop();
    if (!animate) return draw(to);
    anim = spring({ from: shown, to, config: SPRINGS.gentle, onUpdate: draw });
    if (panel) fillPanel();
  }

  // ---------- expandable panel ----------
  let panel = null;
  function fillPanel() {
    const t = store.totals(date), g = store.goals();
    const left = g.kcal - t.kcal;
    const bar = (label, v, goal, color) => h("div", { class: "macro" },
      h("div", { class: "mrow" }, h("span", {}, label), h("span", { class: "num" }, `${r0(v)} / ${goal} g`)),
      h("div", { class: "bar" }, h("i", { style: { width: Math.min(100, (v / goal) * 100) + "%", background: color } })));
    panel.querySelector(".pc").replaceChildren(
      h("div", { class: "label" }, dayTitle(date)),
      h("div", { class: "big num", style: { marginTop: "6px" } }, r0(Math.abs(left)).toLocaleString()),
      h("div", { class: "muted", style: { color: "var(--ink-3)", fontSize: "13px" } }, `${left < 0 ? "kcal over" : "kcal left"} · ${r0(t.kcal).toLocaleString()} of ${g.kcal.toLocaleString()} eaten`),
      bar("Protein", t.p, g.p, "var(--protein)"), bar("Carbs", t.c, g.c, "var(--carbs)"), bar("Fat", t.f, g.f, "var(--fat)"),
      h("div", { class: "links" }, h("button", { onclick: () => { close(); onSettings(); } }, "Settings"), h("button", { onclick: () => { close(); onGrid(); } }, "All meals")));
  }
  function open() {
    panel = h("div", { class: "glass card gauge-panel" }, h("div", { class: "pc" }));
    panel.style.borderRadius = "26px";
    fillPanel();
    document.body.append(panel);
    spring({ from: { s: 0.4, o: 0 }, to: { s: 1, o: 1 }, config: SPRINGS.bouncy, onUpdate: ({ s, o }) => { panel.style.transform = `scale(${s})`; panel.style.opacity = Math.min(1, o); } });
    setTimeout(() => addEventListener("pointerdown", outside, true), 0);
  }
  function outside(e) { if (!panel?.contains(e.target) && !gauge.contains(e.target)) close(); }
  function close() {
    if (!panel) return;
    const p = panel; panel = null; removeEventListener("pointerdown", outside, true);
    spring({ from: { s: 1, o: 1 }, to: { s: 0.6, o: 0 }, config: SPRINGS.snappy, onUpdate: ({ s, o }) => { p.style.transform = `scale(${s})`; p.style.opacity = Math.max(0, o); } }).promise.then(() => p.remove());
  }
  gauge.addEventListener("click", () => (panel ? close() : open()));

  on("entries", ({ date: d }) => { if (d === date) refresh(true); });
  on("kv", (k) => { if (k === "goals") refresh(true); });

  return { setDate, refresh, el: bar, closePanel: close };
}
