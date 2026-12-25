// Settings sheet: you, goals, AI services (order + keys), image studio, relay, keys file, backup.
import { h, toast } from "./dom.js";
import { openSheet } from "./sheet.js";
import * as store from "../core/store.js";
import { PROVIDERS, chain, setChain, status, clearCooldowns } from "../ai/providers.js";
import { IMAGE_GENERATORS, imageChain } from "../ai/images.js";
import { applyKeysText } from "../core/keys.js";
import { openGoals } from "./body.js";
import { openMyFoods } from "./food.js";
import { openSavedMeals } from "./meals.js";
import { myFoods, savedMeals, macroPct, profile } from "../core/life.js";

const link = (t, d, fn) => h("button", { class: "row", onclick: () => { document.activeElement?.blur?.(); fn(); } }, h("div", { class: "grow" }, h("div", { class: "t" }, t), h("div", { class: "d" }, d)), h("span", { class: "chev" }, "›"));
const sw = (on, onToggle) => { const b = h("button", { class: "switch" + (on ? " on" : ""), role: "switch", "aria-checked": on ? "true" : "false" }); b.onclick = (e) => { e.stopPropagation(); b.classList.toggle("on"); onToggle(b.classList.contains("on")); }; return b; };

export function openSettings() {
  openSheet((body, sheet) => {
    const s = store.settings(), g = store.goals();
    const field = (label, key, type = "text", ph = "") => h("div", { class: "row" }, h("div", { class: "grow" }, h("div", { class: "d" }, label),
      h("input", { type, value: s[key] || "", placeholder: ph, autocomplete: "off", autocapitalize: "off", spellcheck: "false", onchange: (e) => { store.setSettings({ [key]: e.target.value.trim() }); clearCooldowns(); } })));
    const goal = (label, key, unit) => h("div", { class: "row" }, h("div", { class: "grow t" }, label),
      h("input", { type: "number", inputmode: "numeric", value: g[key], style: { width: "80px", textAlign: "right" }, onchange: (e) => store.kv.set("goals", { ...store.goals(), [key]: Math.max(0, +e.target.value || 0) }) }), h("span", { class: "d" }, unit));

    // ----- AI services list -----
    const aiList = h("div", { class: "list" });
    const drawAI = () => {
      const c = chain();
      aiList.replaceChildren(...c.map((x, i) => {
        const p = PROVIDERS[x.id], st = status(x.id);
        return h("div", { class: "row" },
          h("span", { class: "dotst " + (st.ok ? "ok" : st.cool ? "warn" : "") }),
          h("button", { class: "grow", style: { textAlign: "left" }, onclick: () => editProvider(x.id, drawAI) }, h("div", { class: "t" }, `${i + 1}. ${p.name}`), h("div", { class: "d" }, `${st.txt} · ${store.settings()[p.modelField] || p.def}`)),
          h("button", { class: "mini", disabled: i === 0, onclick: () => { const cc = chain(); [cc[i - 1], cc[i]] = [cc[i], cc[i - 1]]; setChain(cc); drawAI(); } }, "↑"),
          sw(x.on, (on) => { const cc = chain(); cc[i].on = on; setChain(cc); drawAI(); }));
      }));
    };
    drawAI();
    // ----- image generators -----
    const imgList = h("div", { class: "list" });
    const drawImg = () => imgList.replaceChildren(...imageChain().map((x, i) => {
      const gdef = IMAGE_GENERATORS[x.id];
      const ok = (gdef.keyField ? !!store.settings()[gdef.keyField] : true) && (x.id !== "cloudflare" || !!store.settings().relayUrl);
      return h("div", { class: "row" }, h("span", { class: "dotst " + (ok ? "ok" : "") }),
        h("div", { class: "grow" }, h("div", { class: "t" }, gdef.name), h("div", { class: "d" }, gdef.get)),
        sw(x.on, (on) => { const cc = imageChain(); cc[i].on = on; store.setSettings({ imageChain: cc }); }));
    }));
    drawImg();

    const keysBox = h("textarea", { class: "keys", placeholder: "Paste your fueltrack-keys.txt here\n\ngemini_key = AIza…\nopenai_key = sk-…\nrelay_url = https://…" });
    const file = h("input", { type: "file", accept: ".txt,.json,text/plain,application/json", class: "hidden", onchange: async (e) => { const f = e.target.files[0]; if (f) apply(await f.text()); } });
    const apply = (txt) => { const d = applyKeysText(txt); toast(d.length ? "Updated: " + d.join(", ") : "No keys found (placeholders are ignored)"); keysBox.value = ""; drawAI(); drawImg(); };

    const backupFile = h("input", { type: "file", accept: ".json,application/json", class: "hidden", onchange: async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) restoreBackup(f); } });

    body.append(
      h("h2", {}, "Settings"),
      h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "You")), h("div", { class: "list" }, field("Your name (the companion uses it)", "name", "text", "e.g. VJ"))),
      h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Goals & food")),
        h("div", { class: "list" },
          link("Goals", `${g.kcal.toLocaleString()} kcal · P ${g.p} g · C ${g.c} g · F ${g.f} g · ${g.water || 8} glasses${profile() ? "" : " · set up your profile"}`, openGoals),
          link("My foods", `${myFoods().length} foods from labels & scans`, openMyFoods),
          link("Saved meals", `${savedMeals().length} saved`, () => openSavedMeals({})))),
      h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Companion AI"), h("span", { class: "d" }, "tried top to bottom")), aiList,
        h("p", { class: "muted", style: { margin: "6px 4px 0" } }, "If one is busy or out of free quota, the next one answers. With none available, the on-device companion still logs simple sentences.")),
      h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Dish photos")), imgList,
        h("div", { class: "list", style: { marginTop: "8px" } }, field("OpenAI key (transparent cut-outs)", "openaiKey", "password", "sk-…"))),
      h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Relay"), h("span", { class: "d" }, "for Groq, Mistral, Cloudflare")),
        h("div", { class: "list" }, field("Relay URL", "relayUrl", "url", "https://fueltrack-relay….workers.dev"), field("Relay password", "relayKey", "password"))),
      h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Keys file")), keysBox,
        h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => file.click() }, "Load file"), h("button", { class: "btn primary", onclick: () => apply(keysBox.value) }, "Apply pasted")), file),
      h("div", { class: "group" }, h("div", { class: "gh" }, h("span", { class: "label" }, "Data")),
        h("div", { class: "actions" }, h("button", { class: "btn", onclick: exportBackup }, "Export backup"), h("button", { class: "btn", onclick: () => backupFile.click() }, "Restore backup"), h("a", { class: "btn wide", href: "../classic/", style: { textDecoration: "none", color: "inherit" } }, "Classic app"),
          h("button", { class: "btn danger wide", onclick: resetAll }, "Reset all data…")), backupFile),
      h("p", { class: "muted", style: { textAlign: "center", marginTop: "18px" } }, "FuelTrack Studio 3.1 · your data stays on this phone"),
    );
  });
}

function editProvider(id, redraw) {
  const p = PROVIDERS[id], s = store.settings();
  openSheet((body, sheet) => {
    const k = h("input", { type: "password", value: s[p.keyField] || "", placeholder: p.hint, autocomplete: "off", autocapitalize: "off" });
    const m = h("input", { type: "text", value: s[p.modelField] || p.def, autocomplete: "off", autocapitalize: "off" });
    body.append(h("h2", {}, p.name), h("p", { class: "muted" }, p.get),
      h("div", { class: "list" }, h("div", { class: "row" }, h("div", { class: "grow" }, h("div", { class: "d" }, "API key"), k)), h("div", { class: "row" }, h("div", { class: "grow" }, h("div", { class: "d" }, `Model (default ${p.def})`), m))),
      h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => sheet.close() }, "Cancel"),
        h("button", { class: "btn primary", onclick: () => { store.setSettings({ [p.keyField]: k.value.replace(/\s+/g, ""), [p.modelField]: m.value.trim() || p.def }); clearCooldowns(); sheet.close(); setTimeout(openSettings, 320); } }, "Save")));
  });
}

async function exportBackup() {
  const data = await store.exportAll();
  const file = new File([JSON.stringify(data)], `fueltrack-studio-${new Date().toISOString().slice(0, 10)}.json`, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = h("a", { href: URL.createObjectURL(file), download: file.name }); document.body.append(a); a.click(); a.remove();
}

async function restoreBackup(file) {
  let b;
  try {
    let j; try { j = JSON.parse(await file.text()); } catch { throw new Error("This isn't a FuelTrack backup file."); }
    b = store.readBackup(j);
  } catch (e) { return toast(e.message, 4500); }
  const days = b.entries.map((e) => e.date).sort(), n = b.entries.length;
  const nice = (d) => new Date(d + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const made = Number.isNaN(Date.parse(b.at)) ? "" : ` It was made on ${new Date(b.at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}.`;
  openSheet((body, sheet) => {
    const go = h("button", { class: "btn primary", onclick: async () => {
      go.disabled = true;
      try {
        const r = await store.importAll(b);
        try { sessionStorage.setItem("ftToast", r.foods ? `Backup restored: ${r.foods.toLocaleString()} foods added` : "Backup restored: all its foods were already here"); } catch {}
        const q = new URLSearchParams(location.search); q.delete("open"); q.delete("ask");
        location.replace(location.pathname + (String(q) && "?" + q));
      } catch (e) { go.disabled = false; toast("Nothing was restored. " + e.message, 4500); }
    } }, "Restore");
    body.append(h("h2", {}, "Restore this backup?"),
      h("p", { class: "muted" }, (n ? `It holds ${n.toLocaleString()} foods from ${nice(days[0])} to ${nice(days[days.length - 1])}.` : "It holds no foods.") + made + (b.skipped ? ` ${b.skipped} damaged entries will be left out.` : "")),
      h("p", { class: "muted" }, "Anything missing on this phone is added. What is already here stays as it is. AI keys and dish photos aren't part of a backup."),
      h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => sheet.close() }, "Cancel"), go));
  });
}

function resetAll() {
  openSheet((body, sheet) => body.append(h("h2", {}, "Reset everything?"),
    h("p", { class: "muted" }, "Deletes your diary, chats, dish photos, goals and keys on this phone. Export a backup first if you might want it back."),
    h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => sheet.close() }, "Cancel"),
      h("button", { class: "btn danger", onclick: async () => {
        try { localStorage.setItem("ftNoClassicImport", "1"); } catch {}
        const r = indexedDB.deleteDatabase("fueltrack-studio");
        r.onblocked = r.onsuccess = r.onerror = () => location.reload();
        setTimeout(() => location.reload(), 1500);
      } }, "Delete everything"))));
}
