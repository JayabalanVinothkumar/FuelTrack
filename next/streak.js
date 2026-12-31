// Streak: days in a row with food logged, a month at a time, and the badges on the way.
import * as store from "../studio/src/core/store.js";
import { addDays } from "../studio/src/core/util.js";
import { grad } from "./home.js";
import { play } from "./sound.js";

const BADGES = [3, 7, 14, 30, 60, 100, 200, 365], at = (d) => new Date(d + "T12:00");
/** the row that is running now (today may still be empty), and the longest ever */
export function streaks(today) {
  const has = new Set(store.datesWithEntries().filter((d) => d <= today)); let now = 0, d = has.has(today) ? today : addDays(today, -1); while (has.has(d)) { now++; d = addDays(d, -1); }
  let best = 0, run = 0, prev = ""; for (const x of [...has].sort()) { run = prev && addDays(prev, 1) === x ? run + 1 : 1; prev = x; best = Math.max(best, run); }
  return { now, best, has };
}
export function openStreak(ui) {
  const { h, icon, today } = ui, s = streaks(today()), next = BADGES.find((b) => b > s.now) || s.now, N = Math.min(next, 30), on = Math.round((s.now / next) * N);
  const ang = (i) => Math.PI * (1 - i / N), pt = (a, r) => `${(180 + Math.cos(a) * r).toFixed(1)} ${(172 - Math.sin(a) * r).toFixed(1)}`, gap = N > 20 ? 0.012 : 0.022;
  const arc = Array.from({ length: N }, (_, i) => { const a = ang(i) - gap, b = ang(i + 1) + gap; return `<path style="--i:${i}${i < on ? `;fill:${grad(N > 1 ? i / (N - 1) : 0)}` : ""}" class="${i < on ? "on" : ""}" d="M${pt(a, 142)}L${pt(a, 168)}A168 168 0 0 1 ${pt(b, 168)}L${pt(b, 142)}A142 142 0 0 0 ${pt(a, 142)}z"/>`; }).join("");
  let m = at(today()); m = new Date(m.getFullYear(), m.getMonth(), 1, 12);
  const mon = h("h3"), grid = h("div", { class: "cal" }), fwd = h("button", { class: "round", "aria-label": "Next month", onclick: () => turn(1) }, icon("chev")), turn = (d) => { m.setMonth(m.getMonth() + d); play.tick(); draw(); };
  const key = (y, mo, d) => `${y}-${String(mo + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  function draw() {
    const y = m.getFullYear(), mo = m.getMonth(), t = today(), len = new Date(y, mo + 1, 0).getDate(), lead = (m.getDay() + 6) % 7; mon.textContent = m.toLocaleDateString("en-GB", { month: "long", ...(y !== at(t).getFullYear() && { year: "numeric" }) }); fwd.disabled = key(y, mo, 1).slice(0, 7) >= t.slice(0, 7);
    grid.replaceChildren(...["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => h("span", { class: "sm soft" }, d)), ...Array.from({ length: lead }, () => h("span")), ...Array.from({ length: len }, (_, i) => {
      const d = key(y, mo, i + 1), col = (lead + i) % 7, yes = s.has.has(d), l = yes && col > 0 && i > 0 && s.has.has(addDays(d, -1)), r = yes && col < 6 && i < len - 1 && s.has.has(addDays(d, 1));
      return h("button", { class: [yes && "yes", l && "l", r && "r", d === t && "now"].filter(Boolean).join(" ") || null, disabled: d > t, "aria-label": `${i + 1}${yes ? ", logged" : ""}`, onclick: () => { ui.closeLayers(); ui.home(d); } }, h("i", {}, i + 1));
    }));
  }
  const last = BADGES.filter((b) => b <= s.best).slice(-2), ahead = BADGES.filter((b) => b > s.best).slice(0, 4 - last.length), more = next - s.now;
  const el = h("div", { class: "layer streak", role: "dialog", "aria-label": "Streak" },
    h("div", { class: "streaktop" }, ui.header({ left: h("button", { class: "round", "aria-label": "Back", onclick: () => ui.closeLayer(el) }, icon("back")), title: "Streak", sub: ["Best: ", h("b", {}, `${s.best} ${s.best === 1 ? "day" : "days"}`)], right: h("button", { class: "round", "aria-label": "Share", onclick: () => ui.share(`${s.now} days in a row on FuelTrack`) }, icon("share")) }),
      h("div", { class: "arc" }, h("div", { html: `<svg viewBox="0 0 360 180" aria-hidden="true">${arc}</svg>` }), h("div", { class: "mid" }, icon("flame"), h("div", { class: "big" }, `${s.now} ${s.now === 1 ? "day" : "days"}`), h("div", { class: "sm dim" }, more > 0 ? `${more} more for your ${next} day badge` : "Every badge is yours")))),
    h("div", { class: "paper scroll" }, h("div", { class: "row" }, mon, h("span", { class: "stepper", style: "gap:8px" }, h("button", { class: "round", "aria-label": "Previous month", onclick: () => turn(-1) }, icon("back")), fwd)), h("div", { class: "hatch" }, grid),
      h("div", { class: "badges" }, [...last, ...ahead].map((b) => h("div", { class: "badge" + (b <= s.best ? " got" : "") }, h("i", {}, icon(b <= s.best ? "flame" : "lock")), h("span", { class: "sm b" }, `${b} days`))))));
  play.open(); draw(); ui.openLayer(el);
}
