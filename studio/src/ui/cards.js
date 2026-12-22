// Food cards shown inside the companion's messages.
import { h } from "./dom.js";
import { tile } from "./tile.js";
import { r0, fmtAmount } from "../core/util.js";
import { pressable } from "../core/spring.js";
import * as store from "../core/store.js";

export function foodCard(e, { onOpen } = {}) {
  const t = tile({ dish: e.dish, name: e.name, entryId: e.id });
  const card = h("div", { class: "fcard glass card", "data-entry": e.id },
    t,
    h("div", { class: "info" }, h("div", { class: "name" }, e.name), h("div", { class: "sub" }, subline(e))),
    h("div", { class: "kc num" }, h("b", {}, r0(e.kcal).toLocaleString()), h("span", {}, "kcal")),
  );
  pressable(card, { scale: 0.97 });
  card.addEventListener("click", () => onOpen?.(e.id, t));
  return card;
}
const subline = (e) => [fmtAmount(e.amount, e.unit), e.meal].filter(Boolean).join(" · ");

/** Refresh a card in place after an entry changed (or mark it removed). */
export function refreshCard(card) {
  const e = store.entry(card.dataset.entry);
  if (!e) { card.classList.add("deleted"); return; }
  card.classList.remove("deleted");
  card.querySelector(".name").textContent = e.name;
  card.querySelector(".sub").textContent = subline(e);
  card.querySelector(".kc b").textContent = r0(e.kcal).toLocaleString();
  const t = card.querySelector(".tile");
  if (t && t._tile.dish !== e.dish) { const nt = tile({ dish: e.dish, name: e.name, entryId: e.id }); t.replaceWith(nt); }
}
