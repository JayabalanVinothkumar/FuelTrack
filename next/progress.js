// Progress: one week at a time. Pick a day to see and change what was eaten, log weight, play the week in review.
import * as store from "../studio/src/core/store.js";
import * as life from "../studio/src/core/life.js";
import { addDays, r1 } from "../studio/src/core/util.js";
import { displayName } from "../plate/foods.js";
import { Roll, RM } from "./motion.js";
import { play } from "./sound.js";

const at = (d) => new Date(d + "T12:00");
const LID = '<svg viewBox="0 0 40 26" aria-hidden="true"><circle cx="20" cy="4" r="3.500" fill="#F4A92B"/><path d="M2 26v-5C2 11 9 6 20 6s18 5 18 15v5z" fill="#F75F2E"/><path d="M6 15q3-5 9-6" stroke="#fff" stroke-width="2.200" stroke-linecap="round" fill="none" opacity=".5"/><g class="awake"><circle cx="14" cy="17" r="4.200" fill="#fff"/><circle cx="26" cy="17" r="4.200" fill="#fff"/><circle cx="14" cy="17.400" r="2.300" fill="#241A2B"/><circle cx="26" cy="17.400" r="2.300" fill="#241A2B"/></g><path class="asleep" d="M10.500 17q3.500 2.800 7 0M22.500 17q3.500 2.800 7 0" stroke="#241A2B" stroke-width="1.900" stroke-linecap="round" fill="none"/></svg>';

export function makeProgress(ui) {
  const { h, icon, fmt, today, entryPic, qtyText } = ui;
  let back = 0, picked = null; // weeks before this one, chosen day
  const last = () => addDays(today(), -7 * back), days = () => Array.from({ length: 7 }, (_, i) => addDays(last(), i - 6));
  const span = () => { const d = days(), a = at(d[0]), b = at(d[6]), m = (x) => x.toLocaleDateString("en-GB", { month: "short" }); return `${a.getDate()}${m(a) === m(b) ? "" : " " + m(a)} to ${b.getDate()} ${m(b)}`; };

  const older = h("button", { class: "round", "aria-label": "The week before", onclick: () => week(back + 1) }, icon("back")), newer = h("button", { class: "round", "aria-label": "The week after", onclick: () => week(back - 1) }, icon("chev"));
  const spanEl = h("div", { class: "b", role: "status" }), dateIn = h("input", { type: "date", id: "pick-day", "aria-label": "Go to a date", onchange: () => { if (dateIn.value && dateIn.value <= today()) show(dateIn.value); } });
  const avg = h("span"), avgR = new Roll(avg), avgT = h("div", { class: "tag" });
  const chart = h("div", { class: "weekbars", role: "group", "aria-label": "Calories for each day of the week" }), goalL = h("div", { class: "goal" }, h("span", { class: "sm" }));
  const cols = Array.from({ length: 7 }, (_, i) => { const val = h("span", { class: "val" }), bar = h("span", { class: "col" }, h("span", { class: "lid", html: LID }), h("span", { class: "body" })), name = h("span", { class: "nm" }); const el = h("button", { onclick: () => { picked = days()[i]; play.pick(i); draw(); } }, h("span", { class: "plot" }, val, bar), name); return { el, bar, val, name }; });
  chart.append(goalL, ...cols.map((c) => c.el));
  const dayEl = h("div"), cards = h("div", { class: "pair" }), review = h("button", { class: "reviewcard", onclick: () => openReview() }, h("span", {}, h("span", { class: "b", style: "display:block;font-size:19px" }, "Your week in review"), h("span", { class: "sm" }, "Food, water and movement")), h("span", { class: "round" }, icon("play")));
  const el = h("section", { class: "view", id: "view-progress", "aria-label": "Progress" },
    h("div", { class: "top" }, h("h1", {}, "Progress"), h("label", { class: "round datepick" }, icon("cal"), dateIn)),
    h("div", { class: "row weeknav" }, older, spanEl, newer),
    h("div", { class: "sm soft b" }, "Daily average"), h("div", { class: "n huge2" }, avg, h("small", {}, "kcal")), avgT,
    chart, dayEl, review, cards);

  function week(n) { if (n < 0) return; back = n; picked = null; play.tick(); draw(); }
  function show(date) { back = Math.floor(Math.round((at(today()) - at(date)) / 864e5) / 7); picked = date; play.pick(2); draw(); }
  const facts = () => days().map((d) => ({ d, ...store.totals(d), es: store.entries(d), burn: life.burned(d), water: life.dayInfo(d).water }));

  /** today is still going, so it does not count in averages unless it is the only day */
  const finished = (full) => { const f = full.filter((x) => x.d !== today()); return f.length ? f : full; };

  function draw() {
    const g = store.goals().kcal || 2000, w = facts(), full = w.filter((x) => x.count), done = finished(full), mean = done.length ? done.reduce((a, x) => a + x.kcal, 0) / done.length : 0;
    if (!picked || !w.some((x) => x.d === picked)) picked = (back ? [...full].pop() : null)?.d || last();
    spanEl.textContent = back ? span() : "Last 7 days"; newer.disabled = !back; dateIn.max = today(); dateIn.value = picked;
    avgR.set(fmt(mean)); const diff = Math.round(g - mean);
    avgT.textContent = !full.length ? "Nothing logged in this week" : `${Math.abs(diff) < 25 ? "Right on your goal" : `${fmt(Math.abs(diff))} ${diff > 0 ? "under" : "over"} your goal`}, ${done.length} ${done.length === 1 ? "day" : "days"}${done.length < full.length ? " before today" : " logged"}`;
    const top = Math.max(g * 1.15, ...w.map((x) => x.kcal));
    goalL.style.setProperty("--y", g / top); goalL.firstChild.textContent = `Goal ${fmt(g)}`;
    w.forEach((x, i) => {
      const c = cols[i], on = x.d === picked, long = at(x.d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
      c.el.setAttribute("aria-pressed", on); c.el.setAttribute("aria-label", `${long}, ${x.count ? fmt(x.kcal) + " kcal" : "nothing logged"}`); c.el.title = x.count ? `${fmt(x.kcal)} kcal` : "Nothing logged";
      c.el.classList.toggle("empty", !x.count); c.bar.style.setProperty("--y", x.kcal / top); c.val.style.setProperty("--y", x.kcal / top); c.val.textContent = on && x.count ? fmt(x.kcal) : ""; c.name.textContent = at(x.d).toLocaleDateString("en-GB", { weekday: "short" });
    });
    drawDay(w.find((x) => x.d === picked)); drawCards(); review.hidden = full.length < 2;
  }
  function drawDay(x) {
    const isToday = x.d === today(), name = isToday ? "Today" : at(x.d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
    dayEl.replaceChildren(h("div", { class: "row", style: "margin:22px 0 2px" }, h("h2", {}, name), h("span", { class: "b", style: "font-size:19px" }, `${fmt(x.kcal)} kcal`)),
      h("div", { class: "sm soft", style: "margin-bottom:8px" }, x.count ? `${fmt(x.p)} g protein, ${fmt(x.c)} g carbs, ${fmt(x.f)} g fat` : "Nothing logged"),
      ...x.es.map((e) => h("div", { class: "hit" }, h("button", { class: "open", "aria-label": `Change ${displayName(e)}`, onclick: () => { play.food(e.foodId || e.dish); ui.openFood({ entry: e }); } }, entryPic(e), h("span", { class: "t" }, h("span", { class: "b" }, displayName(e) + ((e.qty || 1) !== 1 ? ` × ${qtyText(e.qty)}` : "")), h("span", { class: "sm soft" }, `${e.meal || "Snacks"}, ${fmt(e.kcal)} kcal`))), h("button", { class: "round", "aria-label": `Remove ${displayName(e)}`, onclick: () => ui.remove(e) }, icon("x")))),
      h("button", { class: "go-btn alt", style: "margin:10px 0 12px;height:52px", onclick: () => ui.addTo(x.d) }, isToday ? "Add food" : "Add food to this day"),
      h("div", { class: "box line row" }, h("span", {}, h("span", { class: "b" }, "Water "), h("span", { class: "soft" }, `${x.water} of ${store.goals().water || 8} glasses`)), h("span", { class: "stepper" }, h("button", { class: "round", "aria-label": "One glass less on this day", disabled: x.water < 1, onclick: () => ui.water(-1, x.d) }, icon("minus")), h("button", { class: "round", "aria-label": "One glass more on this day", onclick: () => ui.water(1, x.d) }, icon("plus")))),
      h("div", { class: "box line" }, h("div", { class: "row", style: "min-height:44px" }, h("span", {}, h("span", { class: "b" }, "Activity "), h("span", { class: "soft" }, `${fmt(x.burn)} kcal burned`)), h("button", { class: "round", "aria-label": "Add activity to this day", onclick: () => ui.openMove(x.d) }, icon("plus"))), ui.exerciseRows(x.d)));
  }
  function drawCards() {
    const ws = life.weights(), now = ws.at(-1), month = ws.filter((x) => x.d >= addDays(today(), -30)), d = month.length > 1 ? r1(now.kg - month[0].kg) : null;
    let n = 0, x = today(); if (!store.totals(x).count) x = addDays(x, -1); while (store.totals(x).count) { n++; x = addDays(x, -1); }
    const spark = h("div", { class: "spark" });
    cards.replaceChildren(h("button", { class: "tile wt", onclick: () => openWeight() }, h("span", { class: "b" }, "Weight"), h("span", { class: "n" }, now ? String(now.kg) : "Add", now ? h("small", {}, "kg") : null), h("span", { class: "sm" }, d == null ? (now ? "Tap to log a new one" : "Tap to log your first") : d === 0 ? "Same as a month ago" : `${d < 0 ? "Down" : "Up"} ${Math.abs(d)} kg in 30 days`), spark),
      h("div", { class: "tile st" }, h("span", { class: "b" }, "In a row"), h("span", { class: "n" }, String(n), h("small", {}, n === 1 ? "day" : "days")), h("span", { class: "sm" }, n ? "with food logged" : "Log a food to start")));
    if (ws.length > 1) line(spark, ws.slice(-12), 44); else spark.remove();
  }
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
    ui.openSheet("Weight", [h("div", { class: "mid" }, h("h2", {}, "What do you weigh today?"), text), h("div", { class: "box", style: "text-align:center" }, h("div", { class: "k", style: "font-size:56px" }, k, h("small", {}, "kg")), r), b, ws.length > 1 ? h("div", { class: "box", style: "margin-top:12px" }, big) : null, ws.length ? h("div", { style: "margin-top:12px" }, rows) : null]);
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
  return { el, draw, show, enter: () => { back = 0; picked = null; } };
}
