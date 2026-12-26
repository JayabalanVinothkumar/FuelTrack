// The first questions: about you, then a daily number you can change. Also opened from Settings.
import * as store from "../studio/src/core/store.js";
import * as life from "../studio/src/core/life.js";
import { r1 } from "../studio/src/core/util.js";
import { Roll } from "./motion.js";
import { Tiffin } from "./tiffin.js";
import { play } from "./sound.js";

export function openSetup(ui, { first = false } = {}) {
  const { h, icon, fmt } = ui, old = life.profile();
  const a = { sex: null, age: 32, height: 170, activity: 1, rate: 0, targetWeight: null, ...old, weight: r1(life.weights().length || old ? life.currentWeight() : 70) };
  let kcal = 0, i = 0, name = store.settings().name || "";
  const box = h("div", { class: "who" }), T = new Tiffin(box), say = h("div", { class: "bubble", role: "status" }); box.removeAttribute("aria-label"); box.setAttribute("aria-hidden", "true");
  const segs = h("div", { class: "segs" }), title = h("h1"), sub = h("p"), panel = h("div", { class: "panel" }), stage = h("div", { class: "sstage" }, h("div", { class: "sun" }), h("div", { class: "grow" }, box), say);
  const backB = h("button", { class: "round", "aria-label": "Back", onclick: () => (i ? go(i - 1) : ui.closeSheet()) }, icon("back")), later = h("button", { class: "b later", onclick: () => ui.closeSheet() }, first ? "Later" : "Cancel");
  const root = h("div", { class: "setup" }, h("div", { class: "row" }, backB, segs, later), h("div", { class: "mid" }, title, sub), stage, panel);
  const next = (label = "Next") => h("button", { class: "go-btn", onclick: () => go(i + 1) }, label);
  const choices = (key, list, done) => { const el = h("div", { class: "choices" }, list.map(([v, t, d], n) => h("button", { "aria-pressed": String(a[key] === v), onclick: (e) => { a[key] = v; [...el.children].forEach((c) => c.setAttribute("aria-pressed", c === e.currentTarget)); play.pick(n + 1); T.hop(); b.disabled = false; done?.(v); } }, h("span", { class: "b" }, t), d ? h("span", { class: "sm" }, d) : null))); const b = next(); b.disabled = a[key] == null; return [el, b]; };
  const measure = (key, o, unit, effect) => { const k = h("span"), R = new Roll(k); return [h("div", { class: "k mid", style: "font-size:52px" }, k, unit ? h("small", {}, unit) : null), ui.ruler({ ...o, value: a[key], onchange: (v) => { a[key] = v; R.set(o.step < 1 ? v.toFixed(1) : String(v)); effect?.(v); } }), next()]; };
  const size = (x, y) => { box.style.scale = `${x} ${y}`; };
  const steps = [
    { t: "What should I call you?", s: "For a proper hello.", bg: "s1", say: "Hi! I'm your tiffin box", p: () => { const n = h("input", { id: "setup-name", class: "namein", placeholder: "Your name", "aria-label": "Your name", maxlength: "30", autocomplete: "given-name", value: name, oninput: () => { name = n.value.trim(); b.textContent = name ? "Next" : "Skip"; T.glance(0, 6, 700); }, onkeydown: (e) => e.key === "Enter" && go(1) }), b = next(name ? "Next" : "Skip"); return [n, b]; } },
    { t: "Male or female?", s: "It changes how much energy a body uses.", bg: "s2", p: () => choices("sex", [["f", "Female"], ["m", "Male"]]) },
    { t: "How old are you?", s: "Bodies need a little less each year.", bg: "s3", say: "I'm steel. I don't age", p: () => measure("age", { min: 18, max: 95, step: 1, label: "Age in years" }, "years") },
    { t: "How tall are you?", s: "Pull the ruler, and I grow with you.", bg: "s4", p: () => measure("height", { min: 130, max: 215, step: 1, label: "Height in centimetres" }, "cm", (v) => size(1, 0.78 + ((v - 130) / 85) * 0.42)) },
    { t: "What do you weigh?", s: "It stays on this phone.", bg: "s5", p: () => measure("weight", { min: 35, max: 180, step: 0.5, label: "Weight in kilograms" }, "kg", (v) => size(0.86 + ((v - 35) / 145) * 0.5, 1)) },
    { t: "How active are you?", s: "In a normal week.", bg: "s2", say: "Do we move much?", p: () => choices("activity", [[0, "I mostly sit", "Desk job"], [1, "I walk about", "Light activity"], [2, "I train", "3 to 5 days a week"], [3, "I never stop", "Hard work or daily sport"]]) },
    { t: "What is your goal?", s: "Slow changes last. This is not medical advice.", bg: "s1", p: () => choices("rate", [[-0.5, "Lose weight", "Half a kilo a week"], [-0.25, "Lose slowly", "A quarter kilo a week"], [0, "Stay", "Keep my weight"], [0.25, "Gain slowly", "A quarter kilo a week"]]) },
    { t: "Your calories a day", s: "Worked out from your answers. Change it if you like.", bg: "s3", say: "This fills me up", p: () => {
      const target = life.targetKcal(a), k = h("span"), R = new Roll(k), split = h("p", { class: "sm soft mid" }), pct = life.macroPct(), lo = a.sex === "m" ? 1500 : 1200; let g; T.fills(1, 1, 1);
      return [h("div", { class: "k mid", style: "font-size:52px" }, k, h("small", {}, "kcal")), split, ui.ruler({ min: lo, max: 4200, step: 10, value: target, label: "Calories a day", onchange: (v) => { kcal = v; g = life.macroGrams(v, pct.p, pct.c, pct.f); R.set(fmt(v)); split.textContent = `${g.p} g protein, ${g.c} g carbs, ${g.f} g fat`; } }),
        h("button", { class: "go-btn", onclick: () => {
          const before = { goals: store.kv.get("goals"), profile: old, name: store.settings().name, w: life.weights().find((w) => w.d === ui.today()) }, logs = !life.weights().length || Math.abs(life.currentWeight() - a.weight) > 0.05;
          life.setProfile({ ...a }); store.kv.set("goals", { ...store.goals(), kcal, ...g }); if (logs) life.logWeight(a.weight, ui.today()); if (name !== before.name) store.setSettings({ name });
          ui.closeSheet(true); play.done(); ui.go("today"); ui.toast({ title: `${fmt(kcal)} kcal a day`, text: "Your goal is saved", undo: first ? null : () => { store.kv.set("goals", before.goals || store.DEFAULT_GOALS); life.setProfile(before.profile); store.setSettings({ name: before.name }); if (logs) before.w ? life.logWeight(before.w.kg, ui.today()) : life.deleteWeight(ui.today()); } });
        } }, "Use this goal")];
    } },
  ];
  segs.append(...steps.map(() => h("i")));
  function go(n) {
    if (n >= steps.length) return; if (n !== i || !panel.firstChild) { i = n; const s = steps[n]; if (n) play.step(n); document.activeElement?.blur?.(); size(1, 1); T.fills(n / 8, n / 8, n / 8); say.classList.remove("on");
      root.dataset.bg = s.bg; title.textContent = s.t; sub.textContent = s.s; [...segs.children].forEach((d, j) => d.classList.toggle("on", j <= n)); panel.replaceChildren(...s.p()); panel.classList.remove("in"); void panel.offsetWidth; panel.classList.add("in"); if (s.say) setTimeout(() => i === n && ui.say(say, s.say), 450); }
  }
  play.open(); ui.openSheet("About you", [root], { full: true, cls: "bleed", closed: () => { if (first) store.kv.set("setupSeen", true); } }); go(0);
}
