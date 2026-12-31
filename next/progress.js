// Progress: a week or a month of days against the goal (tap one to open it on Home), weight, the streak, the week in review.
import * as store from "../studio/src/core/store.js";
import * as life from "../studio/src/core/life.js";
import { addDays, iso, r1 } from "../studio/src/core/util.js";
import { displayName } from "../plate/foods.js";
import { Roll, RM } from "./motion.js";
import { grad } from "./home.js";
import { openStreak, streaks } from "./streak.js";
import { play } from "./sound.js";

const at = (d) => new Date(d + "T12:00"), DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function makeProgress(ui) {
  const { h, icon, fmt, today, entryPic } = ui;
  let back = 0, mode = "week"; // weeks or months before this one
  const monday = () => addDays(today(), -((at(today()).getDay() + 6) % 7) - 7 * back), month = () => { const t = at(today()); return new Date(t.getFullYear(), t.getMonth() - back, 1, 12); };
  const days = () => { if (mode === "week") return Array.from({ length: 7 }, (_, i) => addDays(monday(), i)); const m = month(), one = iso(m); return Array.from({ length: new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate() }, (_, i) => addDays(one, i)); };
  const span = () => { const d = days(), a = at(d[0]), b = at(d.at(-1)), m = (x) => x.toLocaleDateString("en-GB", { month: "short" }); return `${a.getDate()}${m(a) === m(b) ? "" : " " + m(a)} to ${b.getDate()} ${m(b)}`; };

  const older = h("button", { class: "tinynav", onclick: () => turn(back + 1) }, icon("back")), newer = h("button", { class: "tinynav", onclick: () => turn(back - 1) }, icon("chev")), when = h("span", { role: "status" });
  const avg = h("span", { class: "big" }), avgR = new Roll(avg), sub = h("div", { class: "sm dim" });
  const toggle = h("div", { class: "pills", role: "group", "aria-label": "Show" }, [["week", "Week"], ["month", "Month"]].map(([k, t], i) => h("button", { "data-k": k, onclick: () => { if (mode === k) return; mode = k; back = 0; play.pick(i); draw(); } }, t)));
  const chart = h("div", { class: "bars", role: "group", "aria-label": "Calories for each day" }), goalL = h("div", { class: "goal" }, h("span")); let cols = [];
  const weight = h("div"), streak = h("button", { class: "hatch streakcard", onclick: () => openStreak(ui) }), review = h("button", { class: "reviewcard", onclick: () => openReview() }, h("span", {}, h("span", { class: "b", style: "display:block;font-size:19px" }, "Your week in review"), h("span", { class: "sm" }, "Food, water and movement")), h("span", { class: "round" }, icon("play")));
  const el = h("section", { class: "view", id: "view-progress", "aria-label": "Progress" },
    h("div", { class: "dark" }, ui.header({ left: h("button", { class: "round", "aria-label": "Streak", onclick: () => openStreak(ui) }, icon("flame")), title: "Progress", sub: [older, when, newer], right: h("button", { class: "round", "aria-label": "Share", onclick: () => ui.share(shareText()) }, icon("share")) }),
      h("div", { class: "bar2" }, h("div", {}, h("div", { class: "bigline" }, avg, h("span", { class: "unit" }, "kcal")), sub), toggle), h("div", { class: "chart" }, chart, goalL)),
    h("div", { class: "paper" }, h("div", { class: "nub" }), weight, streak, review));

  function turn(n) { if (n < 0) return; back = n; play.tick(); draw(); }
  const facts = () => days().map((d) => ({ d, ...store.totals(d), es: store.entries(d), burn: life.burned(d), water: life.dayInfo(d).water }));
  /** today is still going, so it does not count in averages unless it is the only day */
  const finished = (full) => { const f = full.filter((x) => x.d !== today()); return f.length ? f : full; };
  const shareText = () => { const done = finished(facts().filter((x) => x.count)); return done.length ? `${span()}: ${fmt(done.reduce((a, x) => a + x.kcal, 0) / done.length)} kcal a day on average, goal ${fmt(store.goals().kcal)}` : `${span()}: nothing logged`; };

  function draw() {
    const g = store.goals().kcal || 2000, w = facts(), full = w.filter((x) => x.count), done = finished(full), mean = done.length ? done.reduce((a, x) => a + x.kcal, 0) / done.length : 0, wk = mode === "week", t = today();
    when.textContent = wk ? `Week: ${span()}` : month().toLocaleDateString("en-GB", { month: "long", year: "numeric" }); newer.disabled = !back; older.setAttribute("aria-label", `The ${mode} before`); newer.setAttribute("aria-label", `The ${mode} after`);
    [...toggle.children].forEach((b) => b.setAttribute("aria-pressed", b.dataset.k === mode)); avgR.set(fmt(mean));
    sub.replaceChildren(...(full.length ? ["Daily average: ", h("b", {}, `${done.length} ${done.length === 1 ? "day" : "days"}`)] : [`Nothing logged this ${mode}`]));
    const top = Math.max(g * 1.08, ...w.map((x) => x.kcal));
    if (cols.length !== w.length || chart.dataset.mode !== mode) { chart.dataset.mode = mode; cols = w.map((_, i) => { const val = h("span", { class: "pill" }), body = h("i", {}, val), name = h("span", { class: "nm" }); return { el: h("button", { onclick: () => { play.pick(i % 7); ui.home(days()[i]); } }, h("span", { class: "plot" }, body), name), body, val, name }; }); chart.style.gridTemplateColumns = `repeat(${w.length}, 1fr)`; chart.replaceChildren(...cols.map((c) => c.el)); void chart.offsetWidth; }
    goalL.style.setProperty("--y", g / top); goalL.firstChild.textContent = `Goal ${fmt(g)}`;
    w.forEach((x, i) => {
      const c = cols[i], y = x.kcal / top, over = x.kcal > g + x.burn; c.el.disabled = x.d > t; c.el.className = [x.d === t ? "now" : "", over ? "over" : "", x.count ? "" : "empty", y < 0.2 ? "low" : ""].join(" ").trim(); c.body.style.setProperty("--y", y);
      c.el.setAttribute("aria-label", `${at(x.d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, ${x.count ? `${fmt(x.kcal)} kcal${over ? ", over your goal" : ""}` : "nothing logged"}. Open this day`);
      c.val.textContent = wk && x.count ? fmt(x.kcal) : ""; c.name.textContent = wk ? DAY[i] : i % 7 ? "" : String(i + 1);
    });
    drawWeight(); drawStreak(); review.hidden = !wk || full.length < 2;
  }
  function drawWeight() {
    const ws = life.weights(), now = ws.at(-1), start = ws[0], goal = goalKg(), N = 61, dist = goal != null && start ? start.kg - goal : 0, part = dist ? Math.max(0, Math.min(1, (start.kg - now.kg) / dist)) : 0;
    weight.replaceChildren(h("div", { class: "row wrow" }, h("div", {}, h("div", { class: "bigline" }, h("span", { class: "big" }, now ? String(now.kg) : "Weight"), now ? h("span", { class: "unit" }, "kg") : null), h("div", { class: "sm soft" }, !now ? "Log it to see how it changes" : goal == null ? "No goal weight yet" : Math.abs(now.kg - goal) < 0.05 ? "You reached your goal" : ["To goal: ", h("b", {}, `${r1(Math.abs(now.kg - goal))} kg`)])), h("button", { class: "blackpill", onclick: () => openWeight() }, "Log weight")),
      ...(now ? [h("div", { class: "wticks", "aria-hidden": "true" }, Array.from({ length: N }, (_, i) => h("i", { class: i % 10 ? null : "tall", style: dist && i / (N - 1) <= part && (part > 0 || !i) ? `background:${grad(i / (N - 1))}` : null }))), h("div", { class: "row xs soft" }, h("span", {}, `Start ${start.kg.toFixed(1)}`), h("span", {}, goal == null ? "" : `Goal ${goal.toFixed(1)}`))] : []));
  }
  function drawStreak() {
    const t = today(), s = streaks(t), mon = addDays(t, -((at(t).getDay() + 6) % 7));
    streak.setAttribute("aria-label", `${s.now} day streak. Open`); streak.replaceChildren(h("span", { class: "card" }, h("span", { class: "b row", style: "justify-content:flex-start" }, icon("flame"), `${s.now} day streak`), h("span", { class: "week" }, DAY.map((n, i) => { const d = addDays(mon, i), yes = s.has.has(d); return h("span", { class: (yes ? "yes" : "") + (d === t ? " now" : "") }, h("i", {}, yes ? icon("check") : null), h("span", { class: "xs" }, n.slice(0, 2))); }))));
  }
  const goalKg = () => life.profile()?.targetWeight ?? store.kv.get("goalWeight", null);
  const setGoalKg = (kg) => { const p = life.profile(); p ? life.setProfile({ ...p, targetWeight: kg }) : store.kv.set("goalWeight", kg); };
  /** one line, drawn at its real width */
  function line(box, pts, H, labels) {
    requestAnimationFrame(() => {
      const W = box.clientWidth; if (!W) return; const lo = Math.min(...pts.map((p) => p.kg)), hi = Math.max(...pts.map((p) => p.kg)), t0 = +at(pts[0].d), t1 = +at(pts.at(-1).d) || 1, padT = labels ? 26 : 8, padB = labels ? 24 : 8;
      const X = (p) => 8 + ((+at(p.d) - t0) / (t1 - t0 || 1)) * (W - 16), Y = (p) => (hi === lo ? H / 2 : padT + ((hi - p.kg) / (hi - lo)) * (H - padT - padB)), e = pts.at(-1), day = (p) => at(p.d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Weight from ${pts[0].kg} to ${e.kg} kg"><path d="${pts.map((p, i) => `${i ? "L" : "M"}${X(p).toFixed(1)} ${Y(p).toFixed(1)}`).join("")}" class="ln"/><circle cx="${X(e)}" cy="${Y(e)}" r="5" class="dot"/>${labels ? `<text x="4" y="${H - 4}">${day(pts[0])}</text><text x="${W - 4}" y="${H - 4}" text-anchor="end">${day(e)}</text><text x="4" y="${Y(pts[0]) - 11}">${pts[0].kg}</text><text x="${W - 4}" y="${Y(e) - 11}" text-anchor="end" class="b">${e.kg} kg</text>` : ""}</svg>`;
    });
  }
  function openWeight() {
    play.open(); const ws = life.weights(), known = ws.length || life.profile(), start = r1(life.currentWeight()); let kg = start;
    const k = h("span"), kR = new Roll(k), text = h("p", { class: "soft" }), b = h("button", { class: "go-btn", onclick: () => {
      const before = life.weights().find((w) => w.d === today()); life.logWeight(kg, today()); ui.closeSheet(true); play.done(); ui.toast({ title: `${kg} kg`, text: "Weight saved for today", undo: () => (before ? life.logWeight(before.kg, today()) : life.deleteWeight(today())) });
    } });
    const r = ui.ruler({ min: known ? Math.max(20, Math.round(start) - 15) : 35, max: known ? Math.round(start) + 15 : 180, step: known ? 0.1 : 0.5, value: kg, label: "Weight in kilograms", every: 10, onchange: (v) => { kg = v; kR.set(v.toFixed(1)); const d = r1(kg - start); text.textContent = !ws.length || !d ? "Weigh yourself at the same time of day." : `${Math.abs(d)} kg ${d < 0 ? "less" : "more"} than on ${at(ws.at(-1).d).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.`; b.textContent = `Save ${kg.toFixed(1)} kg`; } });
    const big = h("div", { class: "spark" }), rows = h("div", { class: "box menu", style: "padding-block:2px" }); 
    const list = () => rows.replaceChildren(...life.weights().slice(-6).reverse().map((w) => h("div", { class: "row", style: "min-height:50px" }, h("span", {}, at(w.d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })), h("span", { class: "stepper inl" }, h("span", { class: "b" }, `${w.kg} kg`), h("button", { class: "round", style: "background:none", "aria-label": `Remove ${w.kg} kg`, onclick: () => { life.deleteWeight(w.d); play.pick(0); list(); } }, icon("x"))))));
    list();
    ui.openSheet("Weight", [h("div", { class: "mid" }, h("h2", {}, "What do you weigh today?"), text), h("div", { class: "box", style: "text-align:center" }, h("div", { class: "k", style: "font-size:56px" }, k, h("small", {}, "kg")), r), b, ws.length > 1 ? h("div", { class: "box", style: "margin-top:12px" }, big) : null, h("label", { class: "box row", style: "margin:12px 0 0;padding-block:6px" }, h("span", { class: "b" }, "Goal weight"), h("span", { class: "row", style: "gap:6px" }, h("input", { class: "time", type: "number", inputmode: "decimal", step: "0.1", min: "30", max: "250", style: "width:90px", placeholder: "Not set", "aria-label": "Goal weight in kilograms", value: goalKg() ?? "", onchange: (e) => { const v = parseFloat(e.target.value); setGoalKg(v >= 30 && v <= 250 ? r1(v) : null); } }), h("span", { class: "soft" }, "kg"))), ws.length ? h("div", { style: "margin-top:12px" }, rows) : null]);
    if (ws.length > 1) line(big, ws.slice(-30), 130, true);
  }

  // ---------- the week, told in pages you swipe up ----------
  function openReview() {
    const w = facts(), full = w.filter((x) => x.count), g = store.goals().kcal || 2000, all = full.flatMap((x) => x.es); if (!full.length) return;
    const kcal = full.reduce((a, x) => a + x.kcal, 0), sum = (k) => w.reduce((a, x) => a + x[k], 0), foods = new Map();
    for (const e of all) { const n = displayName(e), f = foods.get(n) || { n, e, times: 0, kcal: 0 }; f.times += e.qty && e.qty >= 1 ? Math.round(e.qty) : 1; f.kcal += e.kcal; foods.set(n, f); }
    const ranked = [...foods.values()].sort((a, b) => b.times - a.times || b.kcal - a.kcal), most = ranked[0], done = finished(full), mean = done.reduce((a, x) => a + x.kcal, 0) / done.length, best = [...done].sort((a, b) => Math.abs(a.kcal - g) - Math.abs(b.kcal - g))[0], bestName = at(best.d).toLocaleDateString("en-GB", { weekday: "long" }), off = Math.round(best.kcal - g);
    const parts = [["Carbs", "c", 4], ["Fat", "f", 9], ["Protein", "p", 4]].map(([n, k, f]) => ({ n, k, g: sum(k), e: sum(k) * f })), pe = parts.reduce((a, x) => a + x.e, 0) || 1; let used = 0;
    parts.sort((a, b) => b.e - a.e).forEach((x, i) => { x.pc = i === 2 ? 100 - used : Math.round((x.e / pe) * 100); used += x.pc; });
    const top = Math.max(g, ...w.map((x) => x.kcal)), mins = w.reduce((a, x) => a + life.dayInfo(x.d).ex.reduce((s, e) => s + (e.min || 0), 0), 0), glasses = sum("water"), burn = sum("burn");
    const big = (t) => h("div", { class: "bigt" + (t.length > 9 ? " long" : "") }, t), page = (cls, ...k) => h("section", { class: "pg " + cls }, ...k);
    const pages = [
      page("p1", h("p", {}, back ? "That week you ate" : "This week you ate"), big(fmt(kcal)), h("p", {}, `kcal, about ${fmt(mean)} on a full day`), h("div", { class: "pile" }, ranked.slice(0, 9).map((f, i) => h("span", { style: `--i:${i}` }, entryPic(f.e))))),
      page("p2", h("p", {}, "You had it most"), big(most.n), h("div", { class: "one-pic" }, entryPic(most.e)), h("p", {}, h("b", { class: "nr" }, String(most.times)), most.times === 1 ? " time" : " times", `, ${fmt(most.kcal)} kcal of your week`)),
      page("p3", h("p", {}, "Closest to your goal"), big(bestName), h("p", {}, `${fmt(best.kcal)} kcal, ${Math.abs(off) < 1 ? "exactly your goal" : `${fmt(Math.abs(off))} ${off > 0 ? "over" : "under"}`}`), h("div", { class: "mini" }, w.map((x) => h("span", { class: x === best ? "on" : null }, h("i", { style: `--y:${x.kcal / top}` }), at(x.d).toLocaleDateString("en-GB", { weekday: "short" }))))),
      page("p4", h("p", {}, "Where the calories came from"), h("div", { class: "blocks" }, parts.map((x) => h("div", { class: "bk-" + x.k, style: `flex-grow:${x.pc}` }, h("b", { class: "nr" }, x.pc + "%"), h("span", {}, h("b", {}, x.n), h("br"), `${fmt(x.g)} g`))))),
      page("p5", h("div", {}, h("p", {}, "You moved for"), big(`${fmt(mins)} min`), h("p", {}, burn ? `${fmt(burn)} kcal burned` : "A short walk next week?")), h("div", {}, h("p", {}, "And drank"), big(`${glasses}`), h("p", {}, `${glasses === 1 ? "glass" : "glasses"} of water, ${r1((glasses * life.GLASS_ML) / 1000)} litres`))),
      page("p6", h("div", { class: "box menu" }, h("div", { class: "row" }, h("div", {}, h("div", { class: "sm soft" }, span()), h("h1", {}, "My week")), ui.smallTiffin()), [["Average", `${fmt(mean)} kcal a day`], ["Most eaten", `${most.n}, ${most.times}×`], ["Closest day", bestName], ["Protein", `${fmt(done.reduce((a, x) => a + x.p, 0) / done.length)} g a day`], ["Water", `${glasses} glasses`], ["Moved", `${fmt(mins)} min`]].map(([a, b]) => h("div", { class: "row", style: "min-height:50px" }, h("span", { class: "soft" }, a), h("span", { class: "b" }, b)))), h("button", { class: "go-btn", onclick: () => { ui.closeSheet(true); play.done(); } }, "Done")),
    ];
    const dots = h("div", { class: "segs", "aria-hidden": "true" }, pages.map(() => h("i"))), scroller = h("div", { class: "pages", tabindex: "0", "aria-label": "Your week, six pages" }, pages), hint = h("button", { class: "nextpg", onclick: () => move(1) }, "Next");
    let i = -1; const set = (n) => { if (n === i) return; const first = i < 0; i = n; [...dots.children].forEach((d, j) => d.classList.toggle("on", j <= n)); pages.forEach((p, j) => p.classList.toggle("on", j === n)); story.dataset.page = n + 1; hint.hidden = n === 5; if (!first) play.step(n + 1); };
    const move = (d) => scroller.scrollTo({ top: Math.max(0, i + d) * scroller.clientHeight, behavior: RM ? "auto" : "smooth" });
    scroller.addEventListener("scroll", () => set(Math.max(0, Math.min(5, Math.round(scroller.scrollTop / (scroller.clientHeight || 1))))));
    scroller.addEventListener("keydown", (e) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); move(d); } });
    const story = h("div", { class: "story" }, scroller, h("div", { class: "storytop" }, dots, h("button", { class: "round", "aria-label": "Close", onclick: () => ui.closeSheet() }, icon("x"))), hint);
    play.hello(); ui.openSheet("Your week in review", [story], { full: true, cls: "bleed" }); set(0);
  }
  return { el, draw, enter: () => { back = 0; } };
}
