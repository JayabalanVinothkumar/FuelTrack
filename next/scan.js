// Scan: the camera with three modes. Food reads a meal, Barcode looks a product up, Label reads a nutrition table.
import * as life from "../studio/src/core/life.js";
import { loadZXing, reader, decode, decodeImage, lookup } from "../studio/src/core/barcode.js";
import { shrink } from "../studio/src/core/shrink.js";
import { openMeal } from "./meal.js";
import { play } from "./sound.js";
import * as see from "./see.js";

const MODES = [["food", "Food", "scan", "Scan food", "Keep the whole plate in frame"], ["barcode", "Barcode", "bar", "Scan barcode", "Hold the barcode inside the frame"], ["label", "Label", "tag", "Scan label", "Fill the frame with the nutrition table"]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function openScan(ui, first = "food") {
  const { h, icon, RM } = ui, sample = ui.PREVIEW ? import("./sample.js") : null;
  let mode = first, stream = null, timer = 0, job = null, dead = false, zx = null, code = "", torch = false, starting = 0;
  const video = h("video", { playsinline: true, autoplay: true, "aria-hidden": "true" }); video.muted = true;
  const still = h("img", { class: "still", alt: "", hidden: true }), chips = h("div", { class: "chips2" }), note = h("div", { class: "note", role: "status", hidden: true }), beam = h("div", { class: "beam" });
  const stage = h("div", { class: "lens" }, video, still, h("div", { class: "shade" }), h("div", { class: "aim" }, h("i"), h("i"), h("i"), h("i"), beam), chips, note);
  const flash = h("button", { class: "round", "aria-label": "Light", "aria-pressed": "false", style: "visibility:hidden", onclick: async () => { torch = !torch; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch }] }); flash.setAttribute("aria-pressed", torch); } catch { torch = false; } } }, icon("bolt"));
  const head = ui.header({ left: h("button", { class: "round", "aria-label": "Close", onclick: () => ui.closeLayer(el) }, icon("x")), title: " ", sub: " ", right: flash });
  const seg = h("div", { class: "modes", role: "group", "aria-label": "What to scan" }, MODES.map(([id, t, ic], i) => h("button", { "data-m": id, onclick: () => { play.pick(i); code = ""; set(id); } }, icon(ic), t)));
  // `cam` opens the phone's own camera, for when this page may not use it
  const file = (capture) => { const f = h("input", { type: "file", accept: "image/*", capture, class: "hiddenfile", tabindex: "-1", "aria-hidden": "true", onchange: () => { const x = f.files[0]; f.value = ""; if (x) fromFile(x); } }); return f; }, lib = file(null), cam = file("environment");
  const shoot = h("button", { class: "shoot", onclick: snap }, icon("scan"));
  const el = h("div", { class: "layer scan", role: "dialog", "aria-label": "Scan" }, stage, head, h("div", { class: "paper dock" }, h("div", { class: "nub" }), seg,
    h("div", { class: "keys" }, h("button", { onclick: () => { if (needsKey()) return; lib.click(); } }, h("i", {}, icon("photo")), "Photos"), shoot, h("button", { onclick: typeIt }, h("i", {}, icon("pen")), "Type it in")), lib, cam));

  function tell(text, ...btns) { note.hidden = !text; note.replaceChildren(...(text ? [h("span", {}, text), ...btns] : [])); }
  const act = (t, f) => h("button", { onclick: f }, t);
  function needsKey() {
    if (mode === "barcode" || sample || see.hasKey()) return false;
    tell("Reading pictures needs an AI key.", act("Add a key", () => { location.href = "studio/?open=settings"; })); return true;
  }
  function set(m) {
    mode = m; job?.abort(); job = null; clearTimeout(timer); const x = MODES.find((y) => y[0] === m); el.dataset.mode = m; el.classList.remove("busy");
    head.querySelector(".ttl").textContent = x[3]; head.querySelector(".stl").textContent = x[4]; [...seg.children].forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === m)); shoot.setAttribute("aria-label", x[3]);
    fresh(); needsKey(); if (m === "barcode") watch();
  }
  function fresh() { still.hidden = true; still.removeAttribute("src"); chips.replaceChildren(); tell(""); if (!stream) start(); else video.play().catch(() => {}); }

  // ---- camera ----
  async function start() {
    if (sample) { const s = await sample; if (!dead && still.hidden) { still.src = s.photo(); still.hidden = false; } return; }
    if (stream || starting || document.hidden) return; starting = 1;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      if (dead || document.hidden) return s.getTracks().forEach((t) => t.stop());
      stream = s; video.srcObject = s; await video.play().catch(() => {}); el.classList.add("live");
      if (s.getVideoTracks()[0].getCapabilities?.().torch) flash.style.visibility = "";
    } catch (e) { if (!dead && note.hidden) tell(e.name === "NotAllowedError" ? "The camera is not allowed here." : "The camera can't be shown here.", act("Take a picture", () => { if (!needsKey()) cam.click(); })); }
    finally { starting = 0; }
  }
  function stop() { stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; el.classList.remove("live"); flash.style.visibility = "hidden"; torch = false; flash.setAttribute("aria-pressed", "false"); }
  const seen = () => { if (document.hidden) stop(); else if (still.hidden) start(); };
  document.addEventListener("visibilitychange", seen);
  /** exactly the part of the picture that the screen shows */
  function grab(max, q) {
    const W = stage.clientWidth, H = stage.clientHeight, vw = video.videoWidth, vh = video.videoHeight, s = Math.max(W / vw, H / vh), sw = W / s, sh = H / s, k = Math.min(1, max / Math.max(sw, sh)), c = document.createElement("canvas");
    c.width = Math.round(sw * k); c.height = Math.round(sh * k); c.getContext("2d").drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", q);
  }
  async function snap() {
    if (el.classList.contains("busy")) return; if (needsKey()) return;
    if (sample) return read({ data: still.src, thumb: still.src });
    if (!video.videoWidth || !stream) return cam.click();
    if (mode === "barcode") return tell("Looking for a barcode. Move closer, and hold it flat.");
    play.pick(4); const shot = { data: grab(1024, 0.8), thumb: grab(420, 0.75) }; video.pause(); read(shot);
  }
  async function fromFile(f) {
    if (mode === "barcode") { try { const Z = await loadZXing(), c = decodeImage(Z, reader(Z), await createImageBitmap(f)); return c ? found(c) : tell("No barcode found in that picture. Try closer and flat."); } catch { return tell("That picture can't be opened."); } }
    try { read(await shrink(f)); } catch { tell("That picture can't be opened."); }
  }

  // ---- food and label ----
  async function read(shot) {
    const me = (job = new AbortController()), off = () => dead || me.signal.aborted; tell(""); chips.replaceChildren(); still.src = shot.data; still.hidden = false; el.classList.add("busy"); await still.decode().catch(() => {});
    try {
      if (mode === "label") {
        const r = sample ? (await sleep(1500), (await sample).label) : await see.readLabel(shot.data, me.signal); if (off()) return; el.classList.remove("busy");
        return r ? labelForm(r) : tell("No nutrition table found. Get closer, with the light on it.", act("Try again", fresh));
      }
      const r = sample ? (await sleep(1700), (await sample).meal) : await see.readMeal(shot.data, me.signal); if (off()) return;
      if (!r.items.length) { el.classList.remove("busy"); return tell("I can't see any food here.", act("Try again", fresh)); }
      label(r.items); await sleep(RM ? 300 : r.items.length * 260 + 900); if (off()) return;
      el.classList.remove("busy"); openMeal(ui, { title: r.title, items: r.items.map(({ x, y, ...i }) => i), photo: shot.thumb, sure: r.sure }); setTimeout(() => !dead && fresh(), 500);
    } catch (e) {
      if (off()) return; el.classList.remove("busy"); const w = see.why(e);
      tell(w.text, w.keys ? act("Open settings", () => { location.href = "studio/?open=settings"; }) : act("Try again", () => { see.again(); read(shot); }), act("New picture", fresh));
    }
  }
  /** name tags on the picture, moved apart where they would cover each other */
  function label(items) {
    const W = stage.clientWidth, H = stage.clientHeight, s = Math.min(W / still.naturalWidth, H / still.naturalHeight), w = still.naturalWidth * s, ht = still.naturalHeight * s, used = [];
    items.slice(0, 6).forEach((x, i) => {
      const px = (W - w) / 2 + ((x.x || 50) / 100) * w, el2 = h("span", { class: "chip2", style: `--i:${i};--dot:${["#34C98B", "#FF5140", "#FF9F1C", "#7B74F9"][i % 4]}` }, x.name); let py = (H - ht) / 2 + ((x.y || 20 + i * 12) / 100) * ht; chips.append(el2);
      const half = el2.offsetWidth / 2 + 8, X = Math.max(half, Math.min(W - half, px)); for (let n = 0; n < 12 && used.some((u) => Math.abs(u.y - py) < 34 && Math.abs(u.x - X) < u.half + half); n++) py += 18;
      py = Math.max(110, Math.min(H - 40, py)); used.push({ x: X, y: py, half }); el2.style.left = X + "px"; el2.style.top = py + "px"; setTimeout(() => !dead && play.pick(i), RM ? 0 : i * 260);
    });
  }
  function labelForm(r = {}) {
    const f = {}, field = (k, t, unit, type = "number") => h("label", { class: "row line" }, h("span", { class: "b" }, t), h("span", { class: "row", style: "gap:6px;flex:1;justify-content:flex-end" }, (f[k] = h("input", { class: "time", style: "flex:1;width:100%", type, inputmode: type === "number" ? "decimal" : null, step: "any", min: "0", value: r[k] ?? "", placeholder: type === "text" ? "Name" : "0", "aria-label": t })), unit ? h("span", { class: "soft unitw" }, unit) : null));
    let unit = r.unit || "g"; const units = h("div", { class: "seg" }, ["g", "ml"].map((u) => h("button", { "aria-pressed": String(u === unit), onclick: (e) => { unit = u; [...units.children].forEach((b) => b.setAttribute("aria-pressed", b === e.currentTarget)); } }, u === "g" ? "Food, per 100 g" : "Drink, per 100 ml")));
    const save = h("button", { class: "go-btn", onclick: () => {
      const v = (k) => Math.max(0, parseFloat(String(f[k].value).replace(",", ".")) || 0); if (!v("kcal") && !v("p") && !v("c") && !v("f")) return f.kcal.focus();
      const sg = v("servingG") || 100, food = life.saveMyFood({ ...(code && { id: "bc" + code, barcode: code }), name: f.name.value.trim() || "My food", unit, kcal: v("kcal") || v("p") * 4 + v("c") * 4 + v("f") * 9, p: v("p"), c: v("c"), f: v("f"), servingG: sg, serving: `${sg} ${unit}` }); code = ""; use(food);
    } }, "Save and choose the amount");
    ui.openSheet("Nutrition label", [h("div", { class: "sheettop" }, h("div", {}, h("h2", {}, r.kcal ? "Check the numbers" : "Type in the label"), h("div", { class: "sm soft" }, "Saved for next time in your foods")), ui.closeB()), units, h("div", { class: "box", style: "padding-block:4px" }, field("name", "Name", "", "text"), field("kcal", "Calories", "kcal"), field("p", "Protein", "g"), field("c", "Carbs", "g"), field("f", "Fat", "g"), field("servingG", "One serving", "g/ml")), save], { closed: () => !dead && fresh() });
  }

  // ---- barcode ----
  async function watch() {
    if (sample) return; const mine = Symbol(); watch.now = mine; const alive = () => !dead && mode === "barcode" && watch.now === mine && !job;
    try { zx ||= await loadZXing(); } catch { return alive() && tell("The barcode reader isn't on this phone yet. Open the app once with internet."); }
    const r = reader(zx), cv = document.createElement("canvas"), hits = {};
    const look = () => {
      if (!alive()) return;
      if (stream && video.videoWidth) {
        const sw = video.videoWidth, sh = Math.round(video.videoHeight * 0.45), s = Math.min(1, 900 / sw); cv.width = sw * s; cv.height = sh * s; cv.getContext("2d").drawImage(video, 0, (video.videoHeight - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
        const c = decode(zx, r, cv); if (c && ((hits[c] = (hits[c] || 0) + 1) >= 2 || c.length === 13)) return found(c);
      }
      timer = setTimeout(look, 170);
    }; look();
  }
  async function found(c) {
    const me = (job = new AbortController()), off = () => dead || me.signal.aborted; clearTimeout(timer); play.pick(4); el.classList.add("busy"); tell(`Looking up ${c}`);
    try { const f = await lookup(c); if (off()) return; el.classList.remove("busy"); use(f); }
    catch (e) { if (off()) return; el.classList.remove("busy"); tell(e.message, ...(e.missing ? [act("Read its label", () => { code = c; set("label"); }), act("Type it in", () => { code = c; labelForm(); })] : []), act("Scan again", () => set("barcode"))); }
  }
  const use = (food) => { ui.closeLayer(el); ui.closeSheet(true); play.done(); ui.openFood({ food: ui.getFood(food.id), meal: ui.mealNow() }); };
  function typeIt() {
    if (mode === "food") { ui.closeLayer(el); return ui.search(); }
    if (mode === "label") return labelForm();
    const n = h("input", { class: "title", style: "text-align:center", inputmode: "numeric", placeholder: "4006381333931", "aria-label": "Number under the barcode", maxlength: "14" });
    ui.openSheet("Type the barcode", [h("div", { class: "mid" }, h("h2", {}, "Number under the barcode"), h("p", { class: "soft" }, "8 to 14 digits")), h("div", { class: "box" }, n), h("button", { class: "go-btn", onclick: () => { const c = n.value.replace(/\D/g, ""); if (c.length < 8) return n.focus(); ui.closeSheet(true); found(c); } }, "Look it up")]); n.focus({ preventScroll: true });
  }
  play.open(); ui.openLayer(el, { closed: () => { dead = true; job?.abort(); clearTimeout(timer); stop(); document.removeEventListener("visibilitychange", seen); } }); set(mode);
}
