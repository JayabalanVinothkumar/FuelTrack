// Catalog view: every meal as an image tile in one calm, uniform grid, grouped by day.
import { h, icon, $$ } from "./dom.js";
import { tile } from "./tile.js";
import * as store from "../core/store.js";
import { on } from "../core/bus.js";
import { dayTitle, daySub, r0, today } from "../core/util.js";
import { gestures } from "../core/gestures.js";
import { pressable, spring, SPRINGS } from "../core/spring.js";

export function createGrid(root, { onOpen, onBack, onSettings, pinch }) {
  const scroller = h("div", { class: "gscroll scroll" });
  const back = h("button", { class: "glass glass-btn", "aria-label": "Back to conversation", onclick: () => onBack() }, icon("thread"));
  const gear = h("button", { class: "glass glass-btn", "aria-label": "Settings", onclick: () => onSettings() }, icon("gear"));
  const bar = h("div", { class: "gbar" }, back, h("div", { class: "sp" }), gear);
  const el = h("div", { id: "grid" }, scroller, bar);
  root.append(el);
  [back, gear].forEach((b) => pressable(b));
  let dirty = true;

  function build() {
    const dates = store.datesWithEntries();
    const n = store.allEntries().length;
    const title = h("div", { class: "gtitle" }, h("h1", {}, "Your table"),
      h("p", {}, n ? `${n} ${n === 1 ? "dish" : "dishes"} across ${dates.length} ${dates.length === 1 ? "day" : "days"}` : "Your meals will gather here."));
    const days = dates.map((d) => {
      const t = store.totals(d);
      return h("section", { class: "gday", "data-date": d },
        h("div", { class: "ghead" }, h("span", { class: "d" }, d === today() ? "Today" : `${dayTitle(d)}, ${daySub(d)}`), h("span", { class: "k num" }, `${r0(t.kcal).toLocaleString()} kcal`)),
        h("div", { class: "gtiles" }, ...store.entries(d).map((e) => {
          const t2 = tile({ dish: e.dish, name: e.name, entryId: e.id });
          t2.dataset.date = d;
          return t2;
        })));
    });
    scroller.replaceChildren(title, ...(days.length ? days : [h("div", { class: "gempty" }, "Nothing logged yet. Pinch back into a day and tell me what you ate.")]));
    dirty = false;
  }
  on("entries", () => { dirty = true; if (el.classList.contains("on")) build(); });

  // tap → open that dish's day; long-press → peek
  let peekEl = null;
  scroller.addEventListener("click", (e) => {
    const t = e.target.closest(".tile"); if (!t || peekEl) return;
    onOpen(t.dataset.entry, t.dataset.date, t);
  });
  gestures(scroller, {
    longPress: (target) => { const t = target.closest?.(".tile"); if (t) peek(t); },
    longPressEnd: () => unpeek(),
    ...pinch,
  });
  function peek(t) {
    const e = store.entry(t.dataset.entry); if (!e) return;
    const r = t.getBoundingClientRect();
    peekEl = h("div", { class: "peek glass card" }, tile({ dish: e.dish, name: e.name }),
      h("div", { class: "n" }, e.name), h("div", { class: "m num" }, `${r0(e.kcal)} kcal · ${r0(e.amount)} ${e.unit} · ${e.meal}`),
      h("div", { class: "m num" }, `P ${r0(e.p)} g · C ${r0(e.c)} g · F ${r0(e.f)} g`));
    document.body.append(peekEl);
    const x = Math.min(innerWidth - 262, Math.max(12, r.left + r.width / 2 - 125)), y = Math.max(80, Math.min(innerHeight - 380, r.top - 60));
    peekEl.style.left = x + "px"; peekEl.style.top = y + "px";
    spring({ from: { s: 0.5, o: 0 }, to: { s: 1, o: 1 }, config: SPRINGS.bouncy, onUpdate: ({ s, o }) => { if (peekEl) { peekEl.style.transform = `scale(${s})`; peekEl.style.opacity = Math.min(1, o); } } });
  }
  function unpeek() {
    const p = peekEl; if (!p) return;
    setTimeout(() => (peekEl = null), 50);
    spring({ from: { s: 1 }, to: { s: 0.7 }, config: SPRINGS.snappy, onUpdate: ({ s }) => { p.style.transform = `scale(${s})`; p.style.opacity = Math.max(0, (s - 0.7) / 0.3); } }).promise.then(() => p.remove());
  }

  return {
    el, scroller,
    prepare(date) {
      if (dirty || !scroller.children.length) build();
      el.classList.add("on");
      const sec = scroller.querySelector(`.gday[data-date="${date}"]`);
      if (sec) scroller.scrollTop = Math.max(0, sec.offsetTop - 70);
      else scroller.scrollTop = 0;
    },
    hide() { el.classList.remove("on"); },
    tileFor: (id) => scroller.querySelector(`.tile[data-entry="${id}"]`),
    visibleTiles() {
      const vh = innerHeight;
      return $$(".gtiles .tile", scroller).filter((t) => { const r = t.getBoundingClientRect(); return r.bottom > 0 && r.top < vh; });
    },
  };
}
