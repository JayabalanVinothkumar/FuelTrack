// Body & activity sheets: water, exercise, weight and the goal wizard (BMR → maintenance → target).
import { h, toast } from "./dom.js";
import { openSheet } from "./sheet.js";
import * as store from "../core/store.js";
import { r0, r1, today } from "../core/util.js";
import * as life from "../core/life.js";
import { field, num } from "./food.js";
import { logToThread, leftLine } from "./log.js";

/** Row of tappable glasses. Tap the last full one to empty it, any other to fill up to it. */
export function drops(date, { onChange } = {}) {
  const box = h("div", { class: "drops" });
  const draw = () => {
    const w = life.dayInfo(date).water, goal = store.goals().water || 8, n = Math.max(goal, w + 1);
    box.replaceChildren(...Array.from({ length: n }, (_, i) => h("button", { class: "drop" + (i < w ? " on" : "") + (i >= goal ? " extra" : ""), "aria-label": `${i + 1} glasses`,
      onclick: (e) => { const nv = i === w - 1 ? i : i + 1; life.setWater(date, nv); e.currentTarget.classList.add("pop"); draw(); onChange?.(nv); } },
      h("span", { html: `<svg viewBox="0 0 24 24"><path d="M12 3.2c3.2 4 6 7.3 6 10.6a6 6 0 0 1-12 0c0-3.3 2.8-6.6 6-10.6z"/></svg>` }))));
  };
  draw();
  box.redraw = draw;
  return box;
}

export function openWater(date = today()) {
  openSheet((body, sheet) => {
    const info = h("p", { class: "muted center" });
    const upd = () => { const w = life.dayInfo(date).water; info.textContent = `${w} × ${life.GLASS_ML} ml = ${r1((w * life.GLASS_ML) / 1000)} L · goal ${store.goals().water || 8} glasses`; };
    body.append(h("h2", {}, "Water"), drops(date, { onChange: upd }), info, h("div", { class: "actions" }, h("button", { class: "btn primary wide", onclick: () => sheet.close() }, "Done")));
    upd();
  });
}

export function openExercise(date = today(), pre = {}) {
  openSheet((body, sheet) => {
    let touched = false;
    const sel = h("select", { class: "select" }, ...life.EXERCISES.map(([n], i) => h("option", { value: i }, n)), h("option", { value: -1 }, "Other (enter calories)"));
    const pick = pre.name ? life.EXERCISES.findIndex((e) => e[0] === pre.name) : 0; sel.value = pick >= 0 ? pick : 0;
    const min = num(pre.min || 30, { inputmode: "numeric" }), kc = num("");
    const est = () => { if (touched) return; const i = +sel.value; if (i >= 0) kc.value = life.exerciseKcal(life.EXERCISES[i][1], +min.value || 0); };
    sel.onchange = () => { touched = false; est(); }; min.oninput = est; kc.oninput = () => (touched = true); est();
    body.append(h("h2", {}, "Exercise"), h("p", { class: "muted" }, `Burn is estimated from your weight (${r1(life.currentWeight())} kg). Overwrite it with your watch's number if you like.`),
      h("div", { class: "list" }, field("Activity", sel), field("Minutes", min), field("Calories burned", kc)),
      h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => sheet.close() }, "Cancel"), h("button", { class: "btn primary", onclick: () => {
        const kcal = +kc.value || 0; if (!kcal) return toast("Enter calories");
        const i = +sel.value; const name = i >= 0 ? life.EXERCISES[i][0] : "Exercise";
        life.addExercise(date, { name, min: +min.value || 0, kcal }); sheet.close();
        logToThread(date, { userText: `🔥 ${name} · ${+min.value || 0} min`, reply: `Nice one! ${r0(kcal)} kcal burned, added to today's budget. ${leftLine(date)}` });
      } }, "Add")));
  });
}

export function openWeight() {
  openSheet((body, sheet) => {
    let kg = life.currentWeight();
    const d = h("input", { type: "date", value: today(), max: today() });
    const kIn = num(r1(kg), { oninput: (e) => (kg = +e.target.value || kg) });
    const set = (v) => { kg = r1(Math.max(20, v)); kIn.value = kg; };
    const list = life.weights().slice(-5).reverse();
    body.append(h("h2", {}, "Weight"),
      h("div", { class: "stepper" }, h("button", { onclick: () => set(kg - 0.1) }, "−"), h("div", { class: "amt" }, kIn, h("span", {}, "kilograms")), h("button", { onclick: () => set(kg + 0.1) }, "+")),
      h("div", { class: "list" }, field("Date", d)),
      list.length ? h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Recent")), h("div", { class: "list" }, ...list.map((w) => h("div", { class: "row" },
        h("div", { class: "grow t" }, new Date(w.d + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })), h("b", { class: "num" }, `${w.kg} kg`),
        h("button", { class: "mini", "aria-label": "Delete", onclick: (e) => { life.deleteWeight(w.d); e.currentTarget.closest(".row").remove(); } }, "✕"))))) : null,
      h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => sheet.close() }, "Cancel"), h("button", { class: "btn primary", onclick: () => { life.logWeight(+kIn.value, d.value || today()); sheet.close(); toast(`Saved ${r1(+kIn.value)} kg`); } }, "Save")));
  });
}

/** Goal wizard: body profile → BMR, maintenance, daily target; macro split; water goal. */
export function openGoals() {
  const g = store.goals();
  const p = life.profile() || { sex: "m", age: 30, height: 172, weight: r1(life.currentWeight()), activity: 0, rate: -0.5, targetWeight: null };
  const pct = life.macroPct();
  openSheet((body, sheet) => {
    let sex = p.sex;
    const sx = h("div", { class: "seg" }, ...[["m", "Male"], ["f", "Female"]].map(([v, t]) => h("button", { class: v === sex ? "on" : "", onclick: (e) => { sex = v; [...sx.children].forEach((b) => b.classList.toggle("on", b === e.currentTarget)); upd(); } }, t)));
    const age = num(p.age), ht = num(p.height), wt = num(r1(life.weights().length ? life.currentWeight() : p.weight));
    const act = h("select", { class: "select" }, ...life.ACTIVITY.map(([t], i) => h("option", { value: i }, t))); act.value = p.activity ?? 0;
    const rate = h("select", { class: "select" }, ...life.RATES.map(([v, t]) => h("option", { value: v }, t))); rate.value = p.rate ?? 0;
    const tw = num(p.targetWeight ?? "");
    const mp = num(pct.p), mc = num(pct.c), mf = num(pct.f), over = num("", { placeholder: "auto" }), water = num(g.water || 8);
    const calc = h("div", { class: "calc nut num" });
    const read = () => ({ sex, age: +age.value || 30, height: +ht.value || 170, weight: +wt.value || 70, activity: +act.value, rate: +rate.value, targetWeight: +tw.value || null });
    const upd = () => {
      const pp = read();
      calc.replaceChildren(h("div", {}, h("b", {}, r0(life.bmr(pp)).toLocaleString()), h("span", {}, "BMR")), h("div", {}, h("b", {}, r0(life.maintenance(pp)).toLocaleString()), h("span", {}, "maintenance")),
        h("div", { class: "goalk" }, h("b", {}, (+over.value || life.targetKcal(pp)).toLocaleString()), h("span", {}, "daily goal")), h("div", {}, h("b", {}, `${(+mp.value || 0) + (+mc.value || 0) + (+mf.value || 0)}%`), h("span", {}, "macros")));
    };
    body.addEventListener("input", upd); body.addEventListener("change", upd);
    body.append(h("h2", {}, "Goals"), h("p", { class: "muted" }, "Tell me about yourself and I'll work out a daily target (Mifflin–St Jeor)."), sx,
      h("div", { class: "list grid3" }, field("Age", age), field("Height cm", ht), field("Weight kg", wt)),
      h("div", { class: "list", style: { marginTop: "8px" } }, field("Activity", act), field("Weekly goal", rate), field("Target weight kg (optional)", tw)),
      calc,
      h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Macro split %"), h("span", { class: "d" }, "protein / carbs / fat")), h("div", { class: "list grid3" }, field("Protein", mp), field("Carbs", mc), field("Fat", mf))),
      h("div", { class: "list grid2", style: { marginTop: "8px" } }, field("Daily kcal (override)", over), field("Water goal (glasses)", water)),
      h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => sheet.close() }, "Cancel"), h("button", { class: "btn primary", onclick: () => {
        const pp = read(), a = +mp.value || 0, b = +mc.value || 0, c = +mf.value || 0;
        if (a + b + c !== 100) return toast("Macros must add up to 100%");
        const kcal = +over.value || life.targetKcal(pp);
        life.setProfile(pp);
        store.kv.set("goals", { ...store.goals(), kcal, ...life.macroGrams(kcal, a, b, c), water: +water.value || 8 });
        if (!life.weights().length || Math.abs(life.currentWeight() - pp.weight) > 0.05) life.logWeight(pp.weight);
        sheet.close(); toast(`Daily goal: ${kcal.toLocaleString()} kcal`);
      } }, "Save goals")));
    upd();
  });
}
