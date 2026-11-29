// Barcode scanner sheet (ZXing, bundled for offline) → Open Food Facts → product saved to My Foods.
import { h, icon } from "./dom.js";
import { openSheet } from "./sheet.js";
import * as store from "../core/store.js";
import { r1 } from "../core/util.js";

let stream = null, timer = 0;
function stopCam() { clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); stream = null; }

function loadZXing() {
  if (window.ZXing) return Promise.resolve(window.ZXing);
  return new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/zxing.min.js"; s.onload = () => res(window.ZXing); s.onerror = () => rej(new Error("Scanner not downloaded yet – open the app once online")); document.head.append(s); });
}
function reader(Z) {
  const hints = new Map(), F = Z.BarcodeFormat;
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128]); hints.set(Z.DecodeHintType.TRY_HARDER, true);
  const r = new Z.MultiFormatReader(); r.setHints(hints); return r;
}
function decode(Z, r, cv) { try { return r.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText(); } catch { return null; } finally { try { r.reset(); } catch {} } }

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
      for (const w of [1000, 1600, 700]) {
        const s = Math.min(1, w / Math.max(img.width, img.height)); cv.width = img.width * s; cv.height = img.height * s;
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        const c = decode(Z, r, cv); if (c) return done(c);
      }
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

async function lookup(code) {
  const have = store.kv.get("customFoods", []).find((f) => f.barcode === code);
  if (have) return have;
  if (!navigator.onLine) throw new Error("You're offline — can't look this one up yet.");
  const fields = "product_name,product_name_en,product_name_de,brands,nutriments,serving_size,serving_quantity,product_quantity_unit,nutrition_data_per";
  let j = null;
  try { const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`); if (r.ok || r.status === 404) j = await r.json(); } catch {}
  const relay = (store.settings().relayUrl || "").replace(/\/+$/, "");
  if (!j && relay) { try { const r = await fetch(`${relay}/off/${code}`, { headers: store.settings().relayKey ? { "x-relay-key": store.settings().relayKey } : {} }); if (r.ok || r.status === 404) j = await r.json(); } catch {} }
  if (!j) throw new Error("Couldn't reach Open Food Facts.");
  const p = j.product, n = p?.nutriments || {};
  let kcal = n["energy-kcal_100g"]; if (kcal == null && n.energy_100g != null) kcal = n.energy_100g / 4.184;
  if (!p || kcal == null) throw Object.assign(new Error("This product isn't in Open Food Facts yet."), { missing: true });
  const unit = String(p.nutrition_data_per || "").includes("ml") || /^(ml|l|cl|dl)$/i.test(p.product_quantity_unit || "") ? "ml" : "g";
  const nm = (p.product_name || p.product_name_en || p.product_name_de || "Product").trim(), br = (p.brands || "").split(",")[0].trim();
  const sq = parseFloat(p.serving_quantity) || 0;
  const food = { id: "bc" + code, barcode: code, name: br && !nm.toLowerCase().includes(br.toLowerCase()) ? `${nm} (${br})` : nm, unit, cat: "My Foods", tags: code,
    kcal: r1(+kcal), p: r1(+n.proteins_100g || 0), c: r1(+n.carbohydrates_100g || 0), f: r1(+n.fat_100g || 0), serving: sq ? p.serving_size || "1 serving" : `100 ${unit}`, servingG: sq || 100 };
  store.kv.set("customFoods", [food, ...store.kv.get("customFoods", []).filter((x) => x.id !== food.id)]);
  return food;
}
