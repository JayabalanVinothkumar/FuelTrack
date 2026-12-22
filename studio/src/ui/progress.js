// Progress: calories per day vs goal, weight trend, average macros, burn, streak and a 5-week projection.
import { h } from "./dom.js";
import { openSheet } from "./sheet.js";
import * as store from "../core/store.js";
import { addDays, today, r0, r1 } from "../core/util.js";
import * as life from "../core/life.js";
import { barChart, lineChart, meter } from "./charts.js";
import { openWeight } from "./body.js";

let range = 7;
export function openProgress() {
  openSheet((body) => {
    const content = h("div", { class: "prog" });
    const seg = h("div", { class: "seg" }, ...[7, 14, 30].map((n) => h("button", { class: n === range ? "on" : "", onclick: (e) => { range = n; [...seg.children].forEach((b) => b.classList.toggle("on", b === e.currentTarget)); draw(); } }, `${n} days`)));
    const draw = () => {
      const days = Array.from({ length: range }, (_, i) => addDays(today(), i - range + 1));
      const tot = days.map((d) => store.totals(d));
      const logged = days.filter((_, i) => tot[i].count);
      const avg = (k) => (logged.length ? logged.reduce((a, d) => a + store.totals(d)[k], 0) / logged.length : 0);
      const exAvg = days.reduce((a, d) => a + life.burned(d), 0) / range;
      const g = store.goals();
      const vals = days.map((d, i) => ({ x: range <= 7 ? new Date(d + "T12:00").toLocaleDateString(undefined, { weekday: "narrow" }) : String(+d.slice(8)), y: tot[i].kcal }));
      const ws = life.weights().slice(-30).map((w) => ({ x: new Date(w.d + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "short" }), y: w.kg }));
      const start = life.weights()[0]?.kg, now = life.currentWeight();
      const prof = life.profile(), tdee = life.tdee();
      const card = (title, sub, ...kids) => h("div", { class: "pcard" }, h("div", { class: "ph" }, h("span", { class: "pt" }, title), sub ? h("span", { class: "ps num" }, sub) : null), ...kids);
      content.replaceChildren(
        h("div", { class: "stats" },
          stat(r0(avg("kcal")).toLocaleString(), "avg kcal"), stat(`${logged.length}/${range}`, "days logged"), stat(life.streak(), "day streak"), stat(r0(exAvg), "burned / day")),
        card("Calories", `goal ${g.kcal.toLocaleString()}`, barChart(vals, g.kcal)),
        card("Weight", start != null ? `${now - start > 0 ? "+" : ""}${r1(now - start)} kg since ${new Date(life.weights()[0].d + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : "",
          lineChart(ws, { goal: prof?.targetWeight ?? null }), h("button", { class: "btn wide", style: { marginTop: "10px" }, onclick: openWeight }, "＋ Log weight")),
        card("Average macros", `${logged.length} logged ${logged.length === 1 ? "day" : "days"}`,
          meter("Protein", avg("p"), g.p, "var(--protein)"), meter("Carbs", avg("c"), g.c, "var(--carbs)"), meter("Fat", avg("f"), g.f, "var(--fat)")),
        tdee && logged.length ? card("Projection", "",
          h("p", { class: "proj" }, "If every day looked like your ", h("b", {}, `${range}-day average`), ", in 5 weeks you'd weigh about ",
            h("b", { class: "num" }, `${r1(now + ((avg("kcal") - exAvg - tdee) * 35) / 7700)} kg`), "."),
          h("p", { class: "muted" }, `Based on your maintenance of ${r0(tdee).toLocaleString()} kcal. Only logged days count.`))
          : card("Projection", "", h("p", { class: "muted" }, prof ? "Log a few days to see where you're heading." : "Set up your goals (age, height, activity) to see a weight projection.")),
      );
    };
    body.append(h("h2", {}, "Progress"), seg, content);
    draw();
  }, { tall: true });
}
const stat = (v, l) => h("div", { class: "stat" }, h("b", { class: "num" }, String(v)), h("span", {}, l));
