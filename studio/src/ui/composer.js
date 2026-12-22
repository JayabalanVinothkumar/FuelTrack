// Glass composer: text, camera (photo of a plate) and barcode. Sits above the iPhone keyboard.
import { h, icon } from "./dom.js";
import { pressable } from "../core/spring.js";

export function createComposer(root, { onSend, onStop, onPlus }) {
  const ta = h("textarea", { rows: 1, placeholder: "What did you eat?", enterkeyhint: "send", "aria-label": "Message" });
  const file = h("input", { type: "file", accept: "image/*", class: "hidden" });
  const cam = h("button", { class: "cbtn attach", "aria-label": "Photo of your plate", onclick: () => file.click() }, icon("camera"));
  const plus = h("button", { class: "cbtn", "aria-label": "Add food, water, exercise…", onclick: () => onPlus() }, icon("plus"));
  const send = h("button", { class: "send", "aria-label": "Send", disabled: true }, icon("up"));
  const bar = h("div", { class: "composer glass" }, plus, cam, ta, send, file);
  const wrap = h("div", { class: "composer-wrap" }, bar);
  root.append(wrap);
  [cam, plus, send].forEach((b) => pressable(b, { scale: 0.86 }));

  let photo = null, busy = false, preview = null;
  const sync = () => {
    ta.style.height = "auto"; ta.style.height = Math.min(120, ta.scrollHeight) + "px";
    const has = ta.value.trim() || photo;
    send.disabled = !(has || busy);
    send.classList.toggle("stop", busy && !has);
    send.replaceChildren(icon(busy && !has ? "stop" : "up"));
  };
  ta.addEventListener("input", sync);
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } });
  send.addEventListener("click", () => (busy && !ta.value.trim() && !photo ? onStop() : submit()));

  file.addEventListener("change", async () => {
    const f = file.files[0]; file.value = ""; if (!f) return;
    photo = await shrink(f);
    preview?.remove();
    preview = h("img", { class: "preview", src: photo.thumb, alt: "" });
    cam.append(preview);
    sync();
    ta.focus({ preventScroll: true });
  });

  function submit() {
    const text = ta.value.trim();
    if (!text && !photo) return;
    onSend({ text, imageData: photo?.data || null, imageThumb: photo?.thumb || null });
    ta.value = ""; photo = null; preview?.remove(); preview = null; sync();
  }

  // keep the composer above the keyboard (iOS visual viewport)
  if (window.visualViewport) {
    const vv = visualViewport;
    const place = () => { const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop); wrap.style.transform = `translateY(${-kb}px)`; wrap.style.paddingBottom = kb ? "8px" : ""; };
    vv.addEventListener("resize", place); vv.addEventListener("scroll", place);
  }
  return {
    setBusy(b) { busy = b; sync(); },
    fill(text) { ta.value = text; sync(); ta.focus(); },
    pickPhoto() { file.click(); },
    el: wrap,
  };
}

/** Resize a photo to 768 px (JPEG 75%) for the AI, plus a small thumbnail for the thread. */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const draw = (max, q) => {
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", q);
  };
  const out = { data: draw(768, 0.75), thumb: draw(360, 0.72) };
  URL.revokeObjectURL(url);
  return out;
}
