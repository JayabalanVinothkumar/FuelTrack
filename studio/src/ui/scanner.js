// Barcode scanner sheet. Reading and looking up live in core/barcode.js.
import { h, icon } from "./dom.js";
import { openSheet } from "./sheet.js";
import { loadZXing, reader, decode, decodeImage, lookup } from "../core/barcode.js";

let stream = null, timer = 0;
function stopCam() { clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); stream = null; }

import { openMyFood } from "./food.js";

export function openScanner({ onProduct }) {
  openSheet(async (body, sheet) => {
    const video = h("video", { playsinline: true, muted: true, autoplay: true });
    const status = h("p", { class: "muted", style: { textAlign: "center", margin: "10px 0" } }, "Starting camera…");
    const num = h("input", { type: "number", inputmode: "numeric", placeholder: "Or type the number under the barcode" });
    const photo = h("input", { type: "file", accept: "image/*", class: "hidden" });
    body.append(h("h2", {}, "Scan a barcode"), h("div", { class: "scanbox" }, video, h("div", { class: "aim" }), h("div", { class: "laser" })), status,
      h("div", { class: "list" }, h("div", { class: "row" }, h("div", { class: "grow" }, num), h("button", { class: "mini", style: { width: "64px" }, onclick: () => go(num.value.replace(/\D/g, "")) }, "Look up"))),
      h("div", { class: "actions" }, h("button", { class: "btn wide", onclick: () => photo.click() }, icon("photo"), "Photo of the barcode")), photo);
    const done = (code) => { stopCam(); go(code); };
    async function go(code) {
      if (!code || code.length < 6) return;
      status.textContent = "Looking up " + code + "…";
      try { const p = await lookup(code); stopCam(); sheet.close(); onProduct(p, code); }
      catch (e) {
        status.textContent = e.message;
        if (e.missing) status.append(h("br"), h("button", { class: "link", onclick: () => { stopCam(); sheet.close(); setTimeout(() => openMyFood({ barcode: code, why: "Not in Open Food Facts yet.", after: (f) => onProduct(f, code) }), 260); } }, "Enter it from the label →"));
      }
    }
    let Z;
    try { Z = await loadZXing(); } catch (e) { status.textContent = e.message; return; }
    const r = reader(Z), cv = document.createElement("canvas");
    photo.onchange = async () => {
      const f = photo.files[0]; photo.value = ""; if (!f) return;
      const img = await createImageBitmap(f);
      const c = decodeImage(Z, r, img); if (c) return done(c);
      status.textContent = "No barcode found in that photo — try closer and flat, or type the number.";
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      if (!video.isConnected) return stopCam();
      video.srcObject = stream; await video.play().catch(() => {});
      status.textContent = "Point at the barcode";
      const seen = {};
      const tick = () => {
        if (!stream) return;
        if (video.videoWidth) {
          const sw = video.videoWidth, sh = Math.round(video.videoHeight * 0.45), sy = (video.videoHeight - sh) / 2, s = Math.min(1, 900 / sw);
          cv.width = sw * s; cv.height = sh * s; cv.getContext("2d").drawImage(video, 0, sy, sw, sh, 0, 0, cv.width, cv.height);
          const c = decode(Z, r, cv);
          if (c) { seen[c] = (seen[c] || 0) + 1; if (seen[c] >= 2 || c.length === 13) return done(c); }
        }
        timer = setTimeout(tick, 170);
      };
      tick();
    } catch (e) { status.textContent = e.name === "NotAllowedError" ? "Camera access was refused — use a photo or type the number." : "Camera unavailable — use a photo or type the number."; }
  }, { onClose: stopCam });
}
