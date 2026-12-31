// Home: one day at a glance. The dial fills with the day's calories around the latest meal; the days and the food sit on the sheet below.
import * as store from "../studio/src/core/store.js";
import * as life from "../studio/src/core/life.js";
import { addDays } from "../studio/src/core/util.js";
import { displayName } from "../plate/foods.js";
import { Roll, Spring } from "./motion.js";
import { streaks } from "./streak.js";
import { play } from "./sound.js";

const STOPS = [[0, 255, 77, 77], [0.36, 255, 159, 28], [0.68, 123, 116, 249], [1, 240, 72, 154]];
/** the app's one gradient: coral, orange, violet, pink */
export function grad(t) {
  const i = Math.max(1, STOPS.findIndex((s) => s[0] >= t)), a = STOPS[i - 1], b = STOPS[i], k = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  return `rgb(${[1, 2, 3].map((j) => Math.round(a[j] + (b[j] - a[j]) * k)).join(" ")})`;
}
const at = (d) => new Date(d + "T12:00"), TICKS = 61;
export const hhmm = (ts) => new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const MACROS = [["Protein", "p"], ["Carbs", "c"], ["Fat", "f"]];

export function makeHome(ui) {
  const { h, icon, fmt, today, S, entryPic, qtyText } = ui;
  let mode = "eaten", range = "";
  // ---- the dark part ----
  const face = h("button", { class: "face", "aria-label": "Profile", onclick: () => ui.tab("profile") }), hello = h("div", { class: "b" }), row = h("div", { class: "sm dim streakline" });
  const n = h("span", { class: "big" }), nR = new Roll(n), sub = h("div", { class: "sm dim" });
  const toggle = h("div", { class: "pills", role: "group", "aria-label": "Show" }, [["left", "Left"], ["eaten", "Eaten"]].map(([k, t], i) => h("button", { "data-k": k, onclick: () => { mode = k; play.pick(i); draw(); } }, t)));
  const dial = h("div", { class: "dial" });
  dial.innerHTML = `<svg viewBox="0 0 360 184" aria-hidden="true">${Array.from({ length: TICKS }, (_, i) => { const a = Math.PI * (1 - i / (TICKS - 1)), r2 = i % 10 ? 173 : 179, p = (r) => `${(180 + Math.cos(a) * r).toFixed(1)} ${(181 - Math.sin(a) * r).toFixed(1)}`; return `<path d="M${p(161)}L${p(r2)}"/>`; }).join("")}</svg>`;
  const ticks = [...dial.querySelectorAll("path")], shot = h("div", { class: "shot" }), more = h("button", { class: "more" });
  dial.append(h("div", { class: "dome" }, shot), more);
  let lit = -1; const fill = new Spring(0, (v) => { const k = Math.round(Math.max(0, Math.min(1, v)) * TICKS); if (k === lit) return; lit = k; ticks.forEach((t, i) => { t.style.stroke = i < k ? grad(i / (TICKS - 1)) : ""; }); }, { time: 0.9, bounce: 0.12 });
  const mac = MACROS.map(([name, k]) => { const pc = h("span", { class: "dim" }), pill = h("span", { class: "pill" }), lvl = h("i", { style: `background:var(--${k})` }); return { k, pc, pill, lvl, el: h("div", { class: "mac" }, h("div", { class: "sm" }, name + " ", pc), h("div", { class: "well" }, lvl, pill)) }; });
  const top = h("div", { class: "dark" },
    h("div", { class: "bar1" }, face, h("div", { class: "grow" }, hello, row), h("button", { class: "round", "aria-label": "Search foods", onclick: () => ui.search() }, icon("search"))),
    h("div", { class: "bar2" }, h("div", {}, h("div", { class: "bigline" }, n, h("span", { class: "unit" }, "kcal")), sub), toggle), dial, h("div", { class: "macs" }, mac.map((m) => m.el)));
  // ---- the sheet ----
  const strip = h("div", { class: "days" }), list = h("div", { class: "hatch list" });
  const shift = (d) => strip.scrollBy({ left: d * strip.clientWidth, behavior: ui.RM ? "auto" : "smooth" });
  const waterN = h("span"), waterR = new Roll(waterN), waterG = h("small"), wave = h("div", { class: "wave", html: '<svg viewBox="0 0 400 12" preserveAspectRatio="none"><path d="M0 6Q25-3 50 6T100 6T150 6T200 6T250 6T300 6T350 6T400 6V12H0z"/></svg>' });
  const less = h("button", { "aria-label": "One glass less", onclick: () => water(-1) }, icon("minus"));
  const moveN = h("span"), moveR = new Roll(moveN), moves = h("div");
  const el = h("section", { class: "view on", id: "view-today", "aria-label": "Home" }, top,
    h("div", { class: "paper" }, h("div", { class: "nub" }),
      h("div", { class: "strip" }, h("button", { "aria-label": "Earlier days", onclick: () => shift(-1) }, icon("back")), strip, h("button", { "aria-label": "Later days", onclick: () => shift(1) }, icon("chev"))),
      list,
      h("div", { class: "pair" },
        h("div", { class: "tile w" }, wave, h("div", { class: "b" }, "Water"), h("div", { class: "n" }, waterN, waterG), h("div", { class: "pm" }, less, h("button", { "aria-label": "One glass more", onclick: () => water(1) }, icon("plus")))),
        h("div", { class: "tile m" }, h("div", { class: "b" }, "Exercise"), h("div", { class: "n" }, moveN, h("small", {}, "kcal")), h("button", { class: "go", onclick: () => ui.openMove(S.day) }, "Log exercise"))), moves));
  function water(d) { ui.water(d, S.day); wave.classList.remove("go"); void wave.offsetWidth; wave.classList.add("go"); }

  function drawStrip() {
    const t = today(), from = [addDays(t, -62), addDays(S.day, -10)].sort()[0], key = from + t;
    if (key !== range) {
      range = key; const out = []; for (let d = from; d <= addDays(t, 2); d = addDays(d, 1)) { const day = d; out.push(h("button", { "data-d": d, disabled: d > t, "aria-label": at(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }), onclick: () => { play.pick(at(day).getDay()); ui.day(day); } }, h("span", {}, at(d).toLocaleDateString("en-GB", { weekday: "short" }).slice(0, 2)), h("b", {}, at(d).getDate()))); }
      strip.replaceChildren(...out);
    }
    for (const b of strip.children) b.setAttribute("aria-pressed", b.dataset.d === S.day);
  }
  /** the chosen day sits fourth, so that the days before it are in view */
  function centre(smooth) { const b = strip.querySelector('[aria-pressed="true"]'); if (b && strip.clientWidth) strip.scrollTo({ left: b.offsetLeft - b.offsetWidth * 3, behavior: smooth && !ui.RM ? "smooth" : "auto" }); }

  let was = "";
  function draw(first) {
    const g = store.goals(), es = ui.lines(), burn = life.burned(S.day), t = es.reduce((a, e) => { for (const k of ["kcal", "p", "c", "f"]) a[k] += e[k]; return a; }, { kcal: 0, p: 0, c: 0, f: 0 }), goal = g.kcal + burn, left = Math.round(goal - t.kcal), name = store.settings().name, run = streaks(today()).now;
    face.replaceChildren(name ? name.trim()[0].toUpperCase() : icon("user")); hello.textContent = name ? `Hello, ${name}` : "Hello";
    row.replaceChildren("Streak: ", icon("flame"), h("b", {}, `${run} ${run === 1 ? "day" : "days"}`));
    nR.set(fmt(mode === "eaten" ? t.kcal : Math.abs(left))); [...toggle.children].forEach((b) => b.setAttribute("aria-pressed", b.dataset.k === mode));
    sub.replaceChildren("Goal: ", h("b", {}, fmt(goal)), "  ", ...(mode === "eaten" ? [left < 0 ? "Over: " : "Left: ", h("b", {}, fmt(Math.abs(left)))] : [left < 0 ? h("b", { class: "hot" }, "over your goal") : "Eaten: ", left < 0 ? "" : h("b", {}, fmt(t.kcal))]));
    const share = mode === "eaten" ? t.kcal / goal : left / goal; first ? fill.jump(share) : fill.to(share);
    const last = es.at(-1), key = last ? last.id + (last.photo ? "p" : "") : "none";
    if (key !== was) { was = key; shot.className = "shot" + (last ? "" : " none"); shot.replaceChildren(last ? entryPic(last) : ""); more.replaceChildren(last ? "View breakdown" : "Scan your meal", h("i", {}, icon(last ? "chev" : "scan"))); more.onclick = () => (last ? breakdown() : ui.scan()); }
    for (const m of mac) { const x = t[m.k] / (g[m.k] || 1); m.pc.textContent = `${Math.round(x * 100)}%`; m.pill.textContent = `${fmt(t[m.k])} / ${fmt(g[m.k])} g`; m.el.style.setProperty("--y", Math.min(1, x)); }
    drawStrip();
    list.replaceChildren(...(es.length ? [...es].reverse().map((e) => h("button", { class: "ate", "aria-label": `Change ${displayName(e)}`, onclick: () => { play.food(e.foodId || e.dish); ui.openEntry(e); } }, h("span", { class: "tm" }, hhmm(e.ts)), h("span", { class: "card" }, h("span", { class: "thumb" }, entryPic(e)), h("span", { class: "grow" }, h("span", { class: "b nm" }, displayName(e) + ((e.qty || 1) !== 1 ? ` × ${qtyText(e.qty)}` : "")), h("span", { class: "sm b" }, `${fmt(e.kcal)} kcal`), h("span", { class: "xs soft" }, `P ${fmt(e.p)} g   C ${fmt(e.c)} g   F ${fmt(e.f)} g`)))))
      : [h("div", { class: "card nothing" }, h("b", {}, "Nothing logged"), h("span", { class: "sm soft" }, S.day === today() ? "Tap + to scan or search your first food." : "Tap + to add food to this day."))]));
    const info = life.dayInfo(S.day), wg = g.water || 8; less.disabled = info.water < 1;
    waterR.set(String(info.water)); waterG.textContent = `of ${wg} glasses`; wave.style.setProperty("--h", Math.min(1, info.water / wg) * 0.86); moveR.set(fmt(burn)); moves.replaceChildren(ui.exerciseRows(S.day));
  }
  function breakdown() {
    play.open(); const es = ui.lines(), g = store.goals(), all = es.reduce((a, e) => a + e.kcal, 0) || 1, sum = (k) => es.reduce((a, e) => a + e[k], 0);
    const energy = [["p", 4], ["c", 4], ["f", 9]].map(([k, x]) => sum(k) * x), tot = energy.reduce((a, b) => a + b, 0) || 1;
    ui.openSheet("Breakdown", [h("div", { class: "sheettop" }, h("div", {}, h("h2", {}, "Breakdown"), h("div", { class: "sm soft" }, `${fmt(all)} kcal of ${fmt(g.kcal + life.burned(S.day))}`)), ui.closeB()),
      h("div", { class: "hatch stack" }, MACROS.map(([name, k], i) => h("div", { class: "card mline" }, h("div", { class: "row" }, h("span", { class: "soft" }, name), h("span", { class: "b" }, `${fmt(sum(k))} of ${fmt(g[k])} g`)), h("div", { class: "track" }, h("i", { style: `width:${Math.min(100, (sum(k) / (g[k] || 1)) * 100)}%;background:var(--${k})` })), h("div", { class: "xs soft" }, `${Math.round((energy[i] / tot) * 100)}% of your calories`)))),
      h("h3", { class: "gap" }, "By meal"), h("div", {}, ui.MEALS.map((m) => { const x = es.filter((e) => (ui.MEALS.includes(e.meal) ? e.meal : "Snacks") === m), k = x.reduce((a, e) => a + e.kcal, 0); return x.length ? h("div", { class: "row line" }, h("span", {}, h("span", { class: "b" }, m), h("span", { class: "sm soft", style: "display:block" }, [...new Set(x.map(displayName))].join(", "))), h("span", { class: "b", style: "flex:none" }, `${fmt(k)} kcal`)) : null; }))]);
  }
  return { el, draw, centre, dome: () => shot.getBoundingClientRect(), nudge: () => { fill.kick(0.6); } };
}
