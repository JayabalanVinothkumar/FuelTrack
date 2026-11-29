// The dish tile: a cut-out food image on the shared studio stage.
// The same visual is used in thread cards, the grid, sheets and as a flyer during transitions,
// so a dish always looks identical wherever it appears.
import { h } from "./dom.js";
import * as store from "../core/store.js";
import { on } from "../core/bus.js";
import { dishPalette } from "../data/foods.js";
import { imageStatus } from "../ai/images.js";
import * as fx from "../gl/fx.js";

const live = new Set(); // mounted tiles

export function tile({ dish, name, entryId, size } = {}) {
  const img = h("img", { class: "cut", alt: "", draggable: "false", decoding: "async" });
  const el = h("div", { class: "tile", "data-dish": dish, "data-entry": entryId || "" }, img);
  if (size) Object.assign(el.style, { width: size + "px", height: size + "px" });
  el._tile = { dish, name, img, state: "empty" };
  live.add(el);
  paint(el, false);
  return el;
}

function fxCanvas(el) {
  let c = el.querySelector("canvas.fx");
  if (!c) {
    c = h("canvas", { class: "fx" });
    const r = Math.max(64, Math.round((el.getBoundingClientRect().width || 76) * Math.min(2, devicePixelRatio || 1)));
    c.width = c.height = Math.min(384, r);
    el.append(c);
  }
  return c;
}

/** Bring a tile up to date with the image store. animate=true plays the reveal shader. */
export async function paint(el, animate) {
  const t = el._tile;
  const rec = store.peekImage(t.dish) || (await store.getImage(t.dish));
  const generating = imageStatus(t.dish) === "generating";
  el.classList.toggle("art", rec?.source === "art");
  if (rec && t.img.getAttribute("src") !== rec.url) {
    t.img.src = rec.url;
    if (animate && el.isConnected) {
      await t.img.decode().catch(() => {});
      const c = fxCanvas(el);
      fx.stop(c);
      t.img.classList.remove("on");
      await fx.reveal(c, t.img, dishPalette(t.name || t.dish), 1.15);
      t.img.classList.add("on");
      requestAnimationFrame(() => c.remove());
    } else {
      t.img.classList.add("on");
    }
    t.state = "image";
  }
  if (generating && el.isConnected) {
    // keep the old image visible underneath while a better one develops
    const c = fxCanvas(el);
    fx.shimmer(c, dishPalette(t.name || t.dish));
    t.state = "generating";
  } else if (!generating && t.state === "generating" && !animate) {
    const c = el.querySelector("canvas.fx"); if (c) { fx.stop(c); c.remove(); }
  }
}

/** Clone a tile for the flyer layer (same image, no listeners). */
export function cloneTile(src) {
  const c = tile({ dish: src._tile.dish, name: src._tile.name });
  const s = src._tile.img.getAttribute("src");
  if (s) { c._tile.img.src = s; c._tile.img.classList.add("on"); }
  c.classList.toggle("art", src.classList.contains("art"));
  return c;
}

// react to the image pipeline
on("image", ({ key }) => {
  for (const el of live) {
    if (!el.isConnected) { if (el._tile.seen) live.delete(el); continue; }
    el._tile.seen = true;
    if (el._tile.dish === key) paint(el, true);
  }
});
on("image:status", ({ key }) => {
  for (const el of live) {
    if (!el.isConnected) continue;
    if (el._tile.dish === key) paint(el, false);
  }
});
