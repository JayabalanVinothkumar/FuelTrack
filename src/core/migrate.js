// One-time import from FuelTrack classic (same origin, IndexedDB "fueltrack"): diary, goals, keys, custom foods.
import * as store from "./store.js";
import { uid } from "./util.js";
import { dishKey } from "../data/foods.js";

function readClassic() {
  return new Promise((res) => {
    let created = false;
    const r = indexedDB.open("fueltrack");
    r.onupgradeneeded = () => { created = true; }; // didn't exist; nothing to import
    r.onerror = () => res(null);
    r.onsuccess = () => {
      const db = r.result;
      if (created || !db.objectStoreNames.contains("kv")) { db.close(); if (created) indexedDB.deleteDatabase("fueltrack"); return res(null); }
      const g = db.transaction("kv").objectStore("kv").get("state");
      g.onsuccess = () => { db.close(); res(g.result || null); };
      g.onerror = () => { db.close(); res(null); };
    };
  });
}

export async function migrateFromClassic() {
  if (store.kv.get("migratedClassic")) return 0;
  const S = await readClassic();
  store.kv.set("migratedClassic", true);
  if (!S) return 0;
  const st = S.settings || {};
  const map = { geminiKey: st.geminiKey, geminiModel: st.geminiModel, geminiLiteModel: st.geminiLiteModel, apiKey: st.apiKey, model: st.model, openrouterKey: st.openrouterKey,
    openrouterModel: st.openrouterModel, groqKey: st.groqKey, groqModel: st.groqModel, mistralKey: st.mistralKey, mistralModel: st.mistralModel, relayUrl: st.relayUrl, relayKey: st.relayKey };
  const patch = Object.fromEntries(Object.entries(map).filter(([, v]) => v));
  if (Object.keys(patch).length) store.setSettings(patch);
  if (S.goals?.kcal) {
    const k = S.goals.kcal;
    store.kv.set("goals", { kcal: k, p: Math.round((k * (S.goals.pPct || 25)) / 400), c: Math.round((k * (S.goals.cPct || 50)) / 400), f: Math.round((k * (S.goals.fPct || 25)) / 900), water: S.goals.water || 8 });
  }
  if (Array.isArray(S.custom) && S.custom.length) {
    store.kv.set("customFoods", S.custom.map((f) => ({ id: f.id, name: f.name, kcal: f.kcal, p: f.p, c: f.c, f: f.f, serving: f.sLabel, servingG: f.sG, unit: f.unit || "g", cat: "My Foods", tags: f.barcode || "", barcode: f.barcode })));
  }
  let n = 0;
  for (const [date, day] of Object.entries(S.days || {})) {
    const food = (day.food || []).filter((x) => x && x.kcal != null);
    if (!food.length) continue;
    const msgId = "m" + uid();
    const ids = [];
    food.forEach((x, i) => {
      const e = { id: "e" + uid(), date, ts: new Date(date + "T08:00").getTime() + i * 60000, meal: x.meal || "Snacks", name: x.name, foodId: x.foodId || null,
        amount: x.grams || 0, unit: x.unit || "g", kcal: +x.kcal || 0, p: +x.p || 0, c: +x.c || 0, f: +x.f || 0, dish: dishKey(x.name), msgId, source: "classic" };
      store.addEntry(e); ids.push(e.id); n++;
    });
    store.addMessage({ id: msgId, date, role: "assistant", text: `Brought over from FuelTrack classic: ${food.length} ${food.length === 1 ? "item" : "items"} for this day.`, entryIds: ids, ts: new Date(date + "T08:00").getTime() - 1000 });
  }
  return n;
}
