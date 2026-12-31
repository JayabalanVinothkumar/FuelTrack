// Activity: pull the hill sideways and the tiffin box walks. The distance becomes a walk in the diary.
import * as life from "../studio/src/core/life.js";
import { addDays } from "../studio/src/core/util.js";
import { Roll, Spring, RM } from "./motion.js";
import { Tiffin } from "./tiffin.js";
import { play } from "./sound.js";

const WALK = "Walking (moderate)", MET = 3.5, MIN_PER_KM = 12, DEG = 60, R = 420, KM_UNITS = (R * Math.PI * DEG) / 180;
const palm = '<path d="M-3 4q-2-34 7-62l6 2Q3-30 5 4z" fill="#A0663C"/><g fill="#2F8F4E"><path d="M6-58q-26-14-38 6 20-8 38-2z"/><path d="M6-58q26-16 40 4-20-6-38 0z"/><path d="M6-60Q-8-84-28-74q20 0 32 16z"/><path d="M6-60q12-26 32-18-20 2-28 18z"/></g><g fill="#7A4A24"><circle cx="2" cy="-54" r="4"/><circle cx="10" cy="-53" r="4"/></g>';
const temple = '<path d="M-34 4v-26h68V4z" fill="#F4C46B"/><path d="M-28-22h56l-5-16h-46z" fill="#E2622F"/><path d="M-22-38h44l-5-15h-34z" fill="#0E7F78"/><path d="M-16-53h32l-5-13h-22z" fill="#F4A92B"/><path d="M-11-66q11-16 22 0z" fill="#E2622F"/><path d="M0-74v-9" stroke="#C98A1B" stroke-width="3" stroke-linecap="round"/><path d="M-8 4v-15q8-9 16 0V4z" fill="#6B2A0E"/><g fill="#FFF3D6"><circle cx="-14" cy="-30" r="3"/><circle cy="-30" r="3"/><circle cx="14" cy="-30" r="3"/><circle cx="-8" cy="-45" r="2.500"/><circle cx="8" cy="-45" r="2.500"/></g>';
const house = '<path d="M-26 4v-30h52V4z" fill="#F7D9C4"/><path d="M-34-24 0-50l34 26z" fill="#C8452A"/><path d="M-6 4v-18H8V4z" fill="#0B6B66"/><path d="M-20-10v-9h9v9zM14-10v-9h8v9z" fill="#7CC4F0"/>';
const stall = '<path d="M-26 4v-20h52V4z" fill="#8A4B2A"/><path d="M-24-16v-24M24-16v-24" stroke="#6B3A20" stroke-width="3"/><path d="M-32-38h64l-6-13h-52z" fill="#fff"/><path d="M-32-38h13l1-13h-8zM-6-38H6l-1-13h-10zM19-38h13l-6-13h-8z" fill="#E5484D"/><path d="M-12-16v-8h8v8zM2-16v-6h7v6z" fill="#DDE2E6"/><text y="-2" text-anchor="middle" font-size="11" font-weight="800" fill="#FFF3D6">TEA</text>';
const bush = '<g fill="#2F8F4E"><circle cx="-10" cy="-6" r="11"/><circle cx="8" cy="-8" r="13"/><circle cx="22" cy="-3" r="8"/></g>';
const marigold = [-14, 0, 13].map((x, i) => `<path d="M${x} 3v-${14 + i * 3}" stroke="#2F8F4E" stroke-width="2.500"/><circle cx="${x}" cy="-${15 + i * 3}" r="6" fill="${i % 2 ? "#F75F2E" : "#F4A92B"}"/><circle cx="${x}" cy="-${15 + i * 3}" r="2.500" fill="#B7791F"/>`).join("");
const stone = (k) => `<path d="M-13 5v-28q0-13 13-13t13 13V5z" fill="#fff"/><path d="M-13-20v-3q0-13 13-13t13 13v3z" fill="#F4C021"/><text data-km="${k}" y="-4" text-anchor="middle" font-size="13" font-weight="800" fill="#241A2B"></text>`;
const THINGS = [palm, marigold, house, bush, temple, palm, marigold, stall, bush, palm, house, marigold, temple, bush, palm, stall, marigold, palm];
const place = (deg, art) => `<g transform="rotate(${deg}) translate(0 -${R})">${art}</g>`;
const HILL = `<svg viewBox="0 0 360 330" aria-hidden="true"><g data-clouds fill="#fff" opacity=".85">${[30, 190, 350, 510].map((x, i) => `<path transform="translate(${x} ${46 + (i % 2) * 34})" d="M0 14a10 10 0 0 1 10-12 14 14 0 0 1 26 2 9 9 0 0 1 2 18H8a8 8 0 0 1-8-8z"/>`).join("")}</g>
<g transform="translate(180 600)"><g data-hill><circle r="${R}" fill="#46A862"/><circle r="${R - 9}" fill="none" stroke="#E9CF9F" stroke-width="13"/><circle r="${R - 9}" fill="none" stroke="#C9A46A" stroke-width="2" stroke-dasharray="9 13"/><circle r="${R - 19}" fill="#3B9656"/>
${THINGS.map((a, i) => place(Math.floor(i / 3) * 60 + 15 + (i % 3) * 15, a)).join("")}${[0, 1, 2, 3, 4, 5].map((k) => place(k * 60, stone(k))).join("")}</g></g></svg>`;
const SKY = ["#FFE3BF", "#BFE4FA", "#A9DBF7", "#FFD0B0", "#D6C6FA"];

export function makeActivity(ui) {
  const { h, icon, fmt, today } = ui;
  const n = h("span", { class: "big" }), nR = new Roll(n), tag = h("div", { class: "sm dim" }), minis = h("div", { class: "minis" }), rows = h("div");
  const scene = h("div", { class: "hillbox", tabindex: "0", role: "slider", "aria-label": "Walk distance in kilometres", "aria-valuemin": "0", "aria-valuemax": "42" }), art = h("div", { html: HILL }), who = h("div", { class: "walker" }), bubble = h("div", { class: "bubble", role: "status" }), hint = h("div", { class: "hintl" }, "Pull to walk"), kmEl = h("div", { class: "kmtag" }), kmR = h("span"), km$ = new Roll(kmR);
  kmEl.append(kmR, " km"); const add = h("button", { class: "go-btn", onclick: save });
  scene.append(art, who, bubble, hint, kmEl);
  const el = h("section", { class: "view", id: "view-activity", "aria-label": "Activity" },
    h("div", { class: "dark" }, ui.header({ title: "Activity", sub: "Pull the hill to log a walk" }), h("div", { class: "row", style: "margin-top:14px;align-items:flex-end" }, h("div", {}, h("div", { class: "bigline" }, n, h("span", { class: "unit" }, "kcal")), tag), minis)),
    h("div", { class: "paper" }, h("div", { class: "nub" }), scene, add, h("button", { class: "go-btn alt", style: "margin-top:10px", onclick: () => ui.openMove(today()) }, "Add something else"), rows));
  const T = new Tiffin(who); who.removeAttribute("aria-label"); who.setAttribute("aria-hidden", "true");
  const hill = art.querySelector("[data-hill]"), clouds = art.querySelector("[data-clouds]"), stones = [...art.querySelectorAll("[data-km]")];
  let km = 0, base = 0, pace = 0, raf = 0, x0 = null, lastX = 0, lastT = 0, whole = 0, steps = 0;
  const walkedToday = () => life.dayInfo(today()).ex.filter((e) => e.name === WALK).reduce((a, e) => a + (e.min || 0), 0) / MIN_PER_KM;
  const baseS = new Spring(0, (v) => { base = v; paint(); }, { time: 0.6, bounce: 0.1 });
  const shown = () => Math.round(km * 10) / 10, mins = () => Math.round(shown() * MIN_PER_KM), kcal = () => life.exerciseKcal(MET, mins());

  function paint() {
    const all = base + km;
    hill.setAttribute("transform", `rotate(${(-all * DEG) % 360})`); clouds.setAttribute("transform", `translate(${-((all * 45) % 160)} 0)`);
    stones.forEach((s) => { const k = +s.dataset.km, v = k + 6 * Math.round((all - k) / 6); const t = v > 0 ? String(v) : v === 0 ? "GO" : ""; if (s.textContent !== t) { s.textContent = t; s.setAttribute("font-size", t === "GO" ? 11 : 13); } });
    if (!RM) { T.tilt.v = Math.sin(all * Math.PI * 8) * (km ? 5 : 0); T.squash.kick(0); }
    scene.style.setProperty("--sky", SKY[Math.floor(all) % SKY.length]);
  }
  function label() {
    const v = shown(); km$.set(v.toFixed(1)); kmEl.classList.toggle("on", v > 0); hint.classList.toggle("off", v > 0); add.disabled = !v; add.textContent = v ? `Add ${v.toFixed(1)} km walk, ${fmt(kcal())} kcal` : "Pull the hill to walk";
    scene.setAttribute("aria-valuenow", v); scene.setAttribute("aria-valuetext", `${v.toFixed(1)} kilometres`);
  }
  function walk(d) {
    km = Math.max(0, Math.min(42, km + d)); const s = Math.floor(km * 8); if (s !== steps) { steps = s; play.foot(s); }
    const w = Math.floor(km + 1e-6); if (w > whole) { play.step(w + 2); T.happy(true); setTimeout(() => T.happy(false), 700); ui.say(bubble, ["One km. Off we go", "Two! My lid is rattling", "Three km. Lovely", "Four? Who are you", "Five km. Tea break?"][w - 1] || `${w} km. Still going`); } whole = w;
    paint(); label();
  }
  const scale = () => scene.clientWidth / 360;
  function coast(t) { const dt = Math.min(0.04, (t - lastT) / 1000 || 0.016); lastT = t; pace *= Math.exp(-dt * 2.1); walk(pace * dt); raf = Math.abs(pace) > 0.03 && km > 0 ? requestAnimationFrame(coast) : 0; }
  scene.addEventListener("pointerdown", (e) => { cancelAnimationFrame(raf); raf = 0; pace = 0; x0 = lastX = e.clientX; lastT = e.timeStamp; scene.setPointerCapture(e.pointerId); });
  scene.addEventListener("pointermove", (e) => { if (x0 == null) return; const d = -(e.clientX - lastX) / scale() / KM_UNITS, dt = Math.max(1, e.timeStamp - lastT) / 1000; pace = pace * 0.6 + (d / dt) * 0.4; lastX = e.clientX; lastT = e.timeStamp; walk(d); });
  const up = (e) => { if (x0 == null) return; const tapped = Math.abs(e.clientX - x0) < 6; x0 = null; if (tapped && !km) { T.hop(); play.hello(); return ui.say(bubble, "Pull me to the left"); } pace = Math.max(-3, Math.min(3, pace)); if (e.timeStamp - lastT > 80) pace = 0; if (!RM && pace) { lastT = performance.now(); raf = requestAnimationFrame(coast); } };
  scene.addEventListener("pointerup", up); scene.addEventListener("pointercancel", up);
  scene.addEventListener("keydown", (e) => { const d = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1, PageUp: 1, PageDown: -1 }[e.key]; if (d) { e.preventDefault(); walk(d); } });

  function save() {
    const v = shown(); if (!v) return; cancelAnimationFrame(raf); raf = 0; const date = today(), k = kcal(), left = km - v;
    const ex = life.addExercise(date, { name: WALK, min: mins(), kcal: k }); base += km; km = 0; whole = steps = 0; baseS.jump(base); void left;
    play.done(); T.hop(); ui.say(bubble, "My legs. My little legs"); label();
    ui.toast({ title: `${v.toFixed(1)} km walked`, text: `${fmt(k)} kcal added to your day`, icon: "run", undo: () => { life.deleteExercise(date, ex.id); play.pick(0); } });
  }
  function draw(first) {
    const burn = life.burned(today()), ex = life.dayInfo(today()).ex, m = ex.reduce((a, e) => a + (e.min || 0), 0); nR.set(fmt(burn)); tag.textContent = m ? `${fmt(m)} min today` : "No activity yet";
    const w = Array.from({ length: 7 }, (_, i) => { const d = addDays(today(), i - 6); return { d, k: life.burned(d) }; }), top = Math.max(1, ...w.map((x) => x.k));
    minis.replaceChildren(...w.map((x, i) => { const day = new Date(x.d + "T12:00"); return h("span", { class: i === 6 ? "on" : null, title: `${fmt(x.k)} kcal`, role: "img", "aria-label": `${day.toLocaleDateString("en-GB", { weekday: "long" })}, ${fmt(x.k)} kcal` }, h("i", { style: `--y:${x.k / top}` }), day.toLocaleDateString("en-GB", { weekday: "narrow" })); }));
    rows.replaceChildren(...(ex.length ? [h("h3", { class: "gap" }, "Today"), ui.exerciseRows(today())] : []));
    const target = walkedToday(); first === true ? baseS.jump(target) : Math.abs(target - baseS.target) > 0.06 && baseS.to(target); label();
  }
  return { el, draw, T };
}
