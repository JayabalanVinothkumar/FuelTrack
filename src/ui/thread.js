// Day threads: a horizontal pager of conversations, one per day.
// Handles message rendering, token streaming, tool chips, cards and the empty-day greeting.
import { h, $$ } from "./dom.js";
import { foodCard, refreshCard } from "./cards.js";
import * as store from "../core/store.js";
import { on } from "../core/bus.js";
import { addDays, today, r0 } from "../core/util.js";
import { spring, rubber, SPRINGS } from "../core/spring.js";
import { gestures } from "../core/gestures.js";
import { greeting } from "../ai/agent.js";
import * as fx from "../gl/fx.js";

const TOOL_LABEL = {
  search_foods: (a) => `Looking up ${String(a.query || "food").toLowerCase()}`,
  log_food: (a) => `Logging ${(a.items || []).length || ""} ${(a.items || []).length === 1 ? "item" : "items"}`.replace("  ", " "),
  update_entry: () => "Updating", delete_entry: () => "Removing", get_day: () => "Checking today", get_history: () => "Looking back",
  log_water: () => "Adding water", log_exercise: (a) => `Logging ${String(a.activity || "exercise").toLowerCase()}`, log_weight: () => "Saving weight",
};

export function createThreads(root, { onDateChange, onOpenEntry, onSuggest, pinch = {} }) {
  const pager = h("div", { id: "pager" });
  const track = h("div", { class: "track" });
  pager.append(track);
  root.append(pager);
  const pages = new Map(); // date -> {el, scroller, msgs}
  let date = today(), x = 0, anim = null, W = innerWidth;

  function page(d) {
    if (pages.has(d)) return pages.get(d);
    const msgs = h("div", { class: "msgs" });
    const scroller = h("div", { class: "thread scroll" }, msgs);
    const el = h("div", { class: "page", "data-date": d }, scroller);
    const p = { el, scroller, msgs, date: d, orb: null };
    pages.set(d, p);
    renderAll(p);
    if (pages.size > 9) for (const k of pages.keys()) { if (Math.abs(daysBetween(k, date)) > 3) { pages.get(k).el.remove(); pages.delete(k); break; } }
    return p;
  }
  const daysBetween = (a, b) => Math.round((new Date(a + "T12:00") - new Date(b + "T12:00")) / 864e5);

  function layout() {
    W = innerWidth;
    for (const [d, p] of pages) {
      const i = daysBetween(d, date);
      const show = Math.abs(i) <= 1;
      p.el.style.transform = `translateX(${i * 100}%)`;
      p.el.style.visibility = show ? "" : "hidden"; // inherit, so hiding the whole layer works
      if (show && !p.el.isConnected) track.append(p.el);
    }
    track.style.transform = `translateX(${x}px)`;
  }
  function mountAround() {
    page(date); page(addDays(date, -1)); if (date < today()) page(addDays(date, 1));
    layout();
  }

  // ---------- rendering ----------
  function renderAll(p) {
    p.msgs.innerHTML = "";
    const list = store.messages(p.date);
    if (!list.length) { p.msgs.append(hello(p)); return; }
    for (const m of list) p.msgs.append(renderMsg(m));
    p.msgs.append(dayTotal(p.date));
  }
  function hello(p) {
    const c = h("canvas", { width: 264, height: 264 });
    const el = h("div", { class: "hello" }, c,
      greetEl(greeting(p.date)),
      h("div", { class: "suggest" }, ...suggestions(p.date).map((s) => h("button", { class: "glass", onclick: () => onSuggest(s.send, p.date) }, s.label))));
    requestAnimationFrame(() => { p.orb = fx.orb(c, ["#9A86FF", "#FF9F7A"]); });
    return el;
  }
  function greetEl(text) {
    const i = text.indexOf("?"); // headline = first question, rest becomes the soft line
    return i > 0 && i < text.length - 1 ? h("div", { class: "greet" }, text.slice(0, i + 1), h("span", {}, text.slice(i + 1).trim())) : h("div", { class: "greet" }, text);
  }
  function suggestions(d) {
    const s = [{ label: "2 idli & sambar", send: "2 idli and a cup of sambar" }, { label: "Filter coffee", send: "a filter coffee" }];
    const y = store.entries(addDays(d, -1));
    if (y.length) s.unshift({ label: "Same as yesterday", send: "same as yesterday" });
    s.push({ label: "How am I doing?", send: "how am I doing today?" });
    return s.slice(0, 4);
  }
  function dayTotal(d) {
    const t = store.totals(d);
    const el = h("div", { class: "day-total num" }, h("span", {}, t.count ? `${r0(t.kcal).toLocaleString()} kcal · ${t.count} ${t.count === 1 ? "item" : "items"}` : ""));
    el.classList.toggle("hidden", !t.count);
    return el;
  }
  function renderMsg(m) {
    if (m.role === "user") {
      return h("div", { class: "msg user", "data-id": m.id },
        m.imageThumb || m.imageData ? h("img", { class: "photo", src: m.imageThumb || m.imageData, alt: "" }) : null,
        m.text ? h("div", { class: "bubble" }, m.text) : null);
    }
    const text = h("div", { class: "text" });
    if (m.text) text.append(document.createTextNode(m.text));
    if (m.streaming) text.append(h("span", { class: "caret" }));
    const el = h("div", { class: "msg ai" + (m.error ? " err" : ""), "data-id": m.id }, text, h("div", { class: "chips" }), h("div", { class: "cards" }));
    renderCards(el, m);
    return el;
  }
  function renderCards(el, m) {
    const box = el.querySelector(".cards");
    const have = new Set($$(".fcard", box).map((c) => c.dataset.entry));
    for (const id of m.entryIds || []) {
      if (have.has(id)) continue;
      const e = store.entry(id);
      if (!e) continue;
      box.append(foodCard(e, { onOpen: onOpenEntry }));
    }
  }
  const findMsgEl = (id) => { for (const p of pages.values()) { const el = p.msgs.querySelector(`[data-id="${id}"]`); if (el) return { el, p }; } return {}; };
  const nearBottom = (p) => p.scroller.scrollHeight - p.scroller.scrollTop - p.scroller.clientHeight < 160;
  const toBottom = (p, smooth = true) => p.scroller.scrollTo({ top: p.scroller.scrollHeight, behavior: smooth ? "smooth" : "auto" });

  // ---------- live updates ----------
  on("messages", ({ date: d, id, op }) => {
    const p = pages.get(d); if (!p) return;
    const m = store.messages(d).find((x) => x.id === id);
    if (op === "add") {
      if (p.msgs.querySelector(".hello")) {
        const hl = p.msgs.querySelector(".hello");
        hl.style.transition = "opacity .35s, transform .45s cubic-bezier(.2,.9,.2,1), filter .35s";
        hl.style.opacity = 0; hl.style.transform = "scale(.9) translateY(-20px)"; hl.style.filter = "blur(8px)";
        setTimeout(() => hl.remove(), 360);
      }
      p.msgs.querySelector(".day-total")?.remove();
      p.msgs.append(renderMsg(m));
      p.msgs.append(dayTotal(d));
      requestAnimationFrame(() => toBottom(p));
    } else if (op === "update" && m) {
      const el = p.msgs.querySelector(`[data-id="${id}"]`); if (!el) return;
      if (m.role === "assistant") {
        renderCards(el, m);
        if (!m.streaming) {
          el.querySelector(".caret")?.remove();
          setTimeout(() => $$(".chip", el).forEach((c) => c.classList.add("gone")), 500);
          setTimeout(() => (el.querySelector(".chips").innerHTML = ""), 900);
          el.classList.toggle("err", !!m.error);
          if (m.via) { el.querySelector(".meta")?.remove(); }
        }
        if (nearBottom(p)) toBottom(p);
      }
    } else if (op === "delete") p.msgs.querySelector(`[data-id="${id}"]`)?.remove();
  });

  on("stream", ({ id, delta }) => {
    const { el, p } = findMsgEl(id); if (!el) return;
    const text = el.querySelector(".text");
    const caret = text.querySelector(".caret");
    // split into word-ish tokens so each word rises on its own
    for (const piece of delta.match(/\s+|[^\s]+/g) || []) {
      const s = h("span", { class: "tok fresh" }, piece);
      text.insertBefore(s, caret);
      setTimeout(() => s.classList.remove("fresh"), 1100);
    }
    if (nearBottom(p)) toBottom(p, false);
  });

  on("tool", ({ id, name, phase, args }) => {
    const { el, p } = findMsgEl(id); if (!el) return;
    const chips = el.querySelector(".chips");
    const key = name + ":" + JSON.stringify(args || {}).slice(0, 60);
    let chip = [...chips.children].find((c) => c.dataset.key === key);
    if (phase === "start" && !chip) {
      chip = h("div", { class: "chip glass", "data-key": key }, h("span", { class: "dot" }), (TOOL_LABEL[name] || (() => name))(args || {}));
      chips.append(chip);
      p.orb?.think?.();
    } else if (phase === "end" && chip) chip.classList.add("done");
    if (nearBottom(p)) toBottom(p, false);
  });

  on("entries", ({ date: d, id, op }) => {
    const p = pages.get(d); if (!p) return;
    const card = p.msgs.querySelector(`.fcard[data-entry="${id}"]`);
    if (card && op !== "add") refreshCard(card);
    const tot = p.msgs.querySelector(".day-total");
    if (tot) tot.replaceWith(dayTotal(d));
  });

  // ---------- paging ----------
  gestures(pager, {
    panStart: () => { anim?.stop(); return true; },
    panMove: ({ dx }) => {
      const atEnd = date >= today() && dx < 0;
      x = atEnd ? rubber(dx, W) : dx;
      layout();
    },
    panEnd: ({ dx, vx }) => {
      const projected = dx + vx * 0.18;
      let dir = 0;
      if (projected < -W * 0.35 && date < today()) dir = 1;
      else if (projected > W * 0.35) dir = -1;
      go(dir, vx);
    },
    ...pinch,
  });

  function go(dir, vx = 0) {
    const target = -dir * W;
    anim?.stop();
    anim = spring({ from: { x }, to: { x: target }, velocity: { x: vx }, config: SPRINGS.default, onUpdate: (v) => { x = v.x; track.style.transform = `translateX(${x}px)`; },
      onRest: () => {
        if (dir) { date = addDays(date, dir); x = 0; mountAround(); onDateChange?.(date, dir); }
      } });
  }

  addEventListener("resize", () => { W = innerWidth; layout(); });
  mountAround();
  requestAnimationFrame(() => toBottom(page(date), false));

  return {
    get date() { return date; },
    setDate(d, dir = 0) {
      if (d === date) return;
      const prev = date; date = d; x = 0; mountAround();
      const p = page(d); requestAnimationFrame(() => toBottom(p, false));
      onDateChange?.(date, dir || (d > prev ? 1 : -1));
    },
    go,
    page,
    current: () => page(date),
    visibleTiles() {
      const p = page(date), vh = innerHeight;
      return $$(".fcard .tile", p.msgs).filter((t) => { const r = t.getBoundingClientRect(); return r.bottom > 0 && r.top < vh && !t.closest(".fcard.deleted"); });
    },
    scrollToEntry(id) {
      const p = page(date), c = p.msgs.querySelector(`.fcard[data-entry="${id}"]`);
      if (c) { const r = c.getBoundingClientRect(); p.scroller.scrollTop += r.top - innerHeight * 0.42; }
      return c;
    },
    orb: () => page(date).orb,
    el: pager,
  };
}
