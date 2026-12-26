// Photograph a meal: Studio's companion reads the picture and logs the foods, without leaving this screen.
import * as store from "../studio/src/core/store.js";
import { displayName } from "../plate/foods.js";
import { Tiffin } from "./tiffin.js";
import { play } from "./sound.js";

export function makePhoto(ui) {
  const { h, icon, fmt } = ui; let ai = null, P = null, open = false;
  // loaded ahead, because the camera may only open straight from a tap
  const ready = () => ai ? Promise.resolve(ai) : Promise.all([import("../studio/src/ai/agent.js"), import("../studio/src/ai/providers.js"), import("../studio/src/core/shrink.js")]).then(([agent, prov, s]) => (ai = { agent, prov, shrink: s.shrink }));
  const cam = h("input", { type: "file", accept: "image/*", capture: "environment", class: "hiddenfile", tabindex: "-1", "aria-hidden": "true" }), lib = h("input", { type: "file", accept: "image/*", class: "hiddenfile", tabindex: "-1", "aria-hidden": "true" });
  const box = h("div", { class: "who2" }), T = new Tiffin(box); box.removeAttribute("aria-label"); box.setAttribute("aria-hidden", "true");
  const hasKey = () => ai.prov.chain().some((c) => { const s = ai.prov.status(c.id); return c.on && (s.ok || s.cool); });
  const btn = (t, f, alt) => h("button", { class: "go-btn" + (alt ? " alt" : ""), onclick: f }, t), two = (...k) => h("div", { class: "two" }, ...k);
  function sheet(title, text, ...rest) {
    const s = [h("div", { class: "shotrow" }, P?.shot ? h("img", { src: P.shot.thumb, alt: "Your photo" }) : null, box), h("div", { class: "mid", role: "status" }, h("h2", {}, title), h("p", { class: "soft" }, text)), ...rest];
    if (open) return ui.fillSheet(title, s); ui.openSheet(title, s, { closed: () => { open = false; if (P && P.state !== "working") P = null; } }); open = true;
  }
  function start() {
    play.pick(1);
    if (P?.state === "working") return working();
    if (!navigator.onLine) return sheet("You're offline", "Reading a photo needs internet. Everything else works without it.", btn("OK", () => ui.closeSheet()));
    if (!ai) return ready().then(start, () => ui.toast({ title: "The camera isn't ready", text: "Check your internet and try again" }));
    if (!hasKey()) return sheet("Photos need an AI key", "Add one in settings and I can work out the calories from a picture.", btn("Open settings", () => { location.href = "studio/?open=settings"; }));
    sheet("Show me your meal", "Take the picture from above, with the whole plate in it.", two(btn("From photos", () => lib.click(), true), btn("Open the camera", () => cam.click())));
  }
  const working = () => { sheet("Looking at your meal", "You can close this. The foods land in your diary by themselves."); T.openWide(); T.chews = 1; };
  async function got(input) {
    const f = input.files[0]; input.value = ""; if (!f) return; P = { state: "working", date: ui.addDate(), ids: [], msgs: [] }; const p = P; working();
    try { p.shot = await ai.shrink(f); } catch { return failed(p, "This picture can't be opened", "Try taking it again."); }
    read(p);
  }
  cam.addEventListener("change", () => got(cam)); lib.addEventListener("change", () => got(lib));
  async function read(p) {
    p.state = "working"; if (open) working(); const before = new Set(store.messages(p.date).map((m) => m.id));
    await ai.agent.send(p.date, { imageData: p.shot.data, imageThumb: p.shot.thumb }).catch(() => {});
    const fresh = store.messages(p.date).filter((m) => !before.has(m.id)), reply = fresh.find((m) => m.role === "assistant"); p.msgs = fresh.map((m) => m.id); p.ids = (reply?.entryIds || []).filter((id) => store.entry(id));
    if (p.ids.length) { p.state = "done"; p.note = reply.via ? reply.text : ""; T.gulp(); play.eat(); play.done(); if (open) return done(p); const es = p.ids.map((id) => store.entry(id)); P = null; return ui.toast({ title: `${es.length} ${es.length === 1 ? "food" : "foods"} from your photo`, text: `${fmt(es.reduce((a, e) => a + e.kcal, 0))} kcal added`, undo: () => p.ids.forEach((id) => store.deleteEntry(id)) }); }
    if (reply?.via) return failed(p, "No food added", reply.text);
    if (!navigator.onLine) return failed(p, "You're offline", "Try again when you have internet.");
    const bad = ai.prov.chain().some((c) => c.on && ai.prov.status(c.id).txt === "key rejected"); failed(p, "Couldn't read the photo", bad ? "An AI key was rejected. Check your keys in settings." : "The AI service didn't answer. Try again in a moment.", bad);
  }
  function failed(p, title, text, settings) {
    p.state = "failed"; T.chews = 0; T.lid.to(0); T.arms.to(0);
    if (!open) { if (ui.busy()) return ui.toast({ title, text }); }
    sheet(title, text, two(settings ? btn("Settings", () => { location.href = "studio/?open=settings"; }, true) : btn("New photo", () => { P = null; cam.click(); }, true), p.shot ? btn("Try again", () => { p.msgs.forEach((id) => store.deleteMessage(id)); ai.prov.clearCooldowns(); read(p); }) : btn("Close", () => ui.closeSheet())));
  }
  function done(p) {
    const es = p.ids.map((id) => store.entry(id)).filter(Boolean); if (!es.length) return ui.closeSheet(true);
    sheet(`Added ${es.length} ${es.length === 1 ? "food" : "foods"}`, `${fmt(es.reduce((a, e) => a + e.kcal, 0))} kcal. Tap one to change it.`,
      h("div", { class: "box", style: "padding-block:4px" }, es.map((e) => h("div", { class: "hit" }, h("button", { class: "open", onclick: () => { open = false; P = null; ui.openFood({ entry: e }); } }, ui.entryPic(e), h("span", { class: "t" }, h("span", { class: "b" }, displayName(e)), h("span", { class: "sm soft" }, `${fmt(e.amount)} ${e.unit}, ${fmt(e.kcal)} kcal`))), h("button", { class: "round", "aria-label": `Remove ${displayName(e)}`, onclick: () => { store.deleteEntry(e.id); play.unfood(e.dish); done(p); } }, icon("x"))))),
      p.note ? h("p", { class: "sm soft", style: "margin:0 4px 12px" }, p.note) : null, two(btn("Remove all", () => { const gone = es.map((e) => ({ ...e })); gone.forEach((e) => store.deleteEntry(e.id)); ui.closeSheet(true); ui.toast({ title: "Photo foods removed", text: `${gone.length} taken out`, undo: () => gone.forEach((e) => store.addEntry(e)) }); }, true), btn("Done", () => ui.closeSheet(true))));
  }
  return { start, ready, inputs: [cam, lib] };
}
