// Spring-driven bottom sheet with drag-to-dismiss and an optional hero tile that flies in from its source.
import { h } from "./dom.js";
import { spring, SPRINGS, rubber } from "../core/spring.js";
import { cloneTile } from "./tile.js";

let current = null;

export function openSheet(build, { heroFrom = null, onClose, tall = false } = {}) {
  current?.close(true);
  const scrim = h("div", { class: "scrim" });
  const body = h("div", { class: "sbody" });
  const sheet = h("div", { class: "sheet" + (tall ? " tall" : ""), role: "dialog" }, h("div", { class: "grab" }), body);
  document.body.append(scrim, sheet);
  const api = { close, body, sheet };
  build(body, api);

  let y = sheet.offsetHeight + 40, anim;
  const place = () => { sheet.style.transform = `translateY(${y}px)`; scrim.style.opacity = String(Math.max(0, 1 - y / (sheet.offsetHeight || 1))); };
  place();
  anim = spring({ from: { y }, to: { y: 0 }, config: { stiffness: 300, damping: 28 }, onUpdate: (v) => { y = v.y; place(); } });

  // hero: the tapped tile flies into the sheet's hero slot
  const hero = body.querySelector(".hero .tile");
  if (heroFrom && hero) {
    const from = heroFrom.getBoundingClientRect();
    const fl = cloneTile(heroFrom);
    fl.style.width = from.width + "px"; fl.style.height = from.height + "px";
    document.getElementById("flyers").append(fl);
    hero.style.visibility = "hidden"; heroFrom.style.visibility = "hidden";
    const go = () => {
      const to = hero.getBoundingClientRect();
      const s = to.width / from.width;
      spring({ from: { x: from.left, y: from.top, s: 1 }, to: { x: to.left, y: to.top, s }, config: { stiffness: 260, damping: 22 },
        onUpdate: (v) => { fl.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.s})`; fl.style.borderRadius = 30 / v.s + "px"; } })
        .promise.then(() => { hero.style.visibility = ""; fl.remove(); heroFrom.style.visibility = ""; });
    };
    // aim at where the hero will be once the sheet has settled
    anim.promise.then(() => {}); requestAnimationFrame(() => setTimeout(go, 16));
  }

  // drag down to dismiss (from the grab area or when content is scrolled to top)
  let startY = null, lastY = 0, lastT = 0, v = 0;
  sheet.addEventListener("pointerdown", (e) => {
    if (body.scrollTop > 0 && !e.target.closest(".grab")) return;
    if (e.target.closest("input,textarea,select,button,.seg,.stepper,.catchips,.drops")) return;
    startY = e.clientY; lastY = e.clientY; lastT = performance.now(); v = 0; anim?.stop();
  });
  addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerup", up);
  function move(e) {
    if (startY == null) return;
    const dy = e.clientY - startY; const now = performance.now();
    v = ((e.clientY - lastY) / Math.max(1, now - lastT)) * 1000; lastY = e.clientY; lastT = now;
    y = dy > 0 ? dy : rubber(dy, 400, 0.3); place();
  }
  function up() {
    if (startY == null) return; startY = null;
    if (y > 140 || v > 900) close(false, v);
    else anim = spring({ from: { y }, to: { y: 0 }, velocity: { y: v }, config: SPRINGS.bouncy, onUpdate: (q) => { y = q.y; place(); } });
  }
  scrim.addEventListener("click", () => close());

  function close(instant = false, vel = 0) {
    if (current === api) current = null;
    removeEventListener("pointermove", move); removeEventListener("pointerup", up);
    document.activeElement?.blur?.();
    onClose?.();
    if (instant) { sheet.remove(); scrim.remove(); return; }
    anim?.stop();
    spring({ from: { y }, to: { y: sheet.offsetHeight + 60 }, velocity: { y: vel }, config: SPRINGS.snappy, onUpdate: (q) => { y = q.y; place(); } })
      .promise.then(() => { sheet.remove(); scrim.remove(); });
  }
  current = api;
  return api;
}
export const closeSheet = () => current?.close();
