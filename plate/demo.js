// Test data for ?demo (a separate diary, never the real one). ?demo=reset puts it back.
const ID = {
  idli: "f-idli", dosa: "f-masala-dosa", coffee: "f-filter-coffee-milk-sugar", sambar: "f-sambar", vada: "f-medu-vada",
  chutney: "f-coconut-chutney", biryani: "f-chicken-biryani-dindigul-ambur", curd: "f-curd-rice", tea: "f-indian-tea-full-milk-2-tsp-sugar",
  chapati: "f-chapati-roti", dal: "f-dal-lentil-curry", uttapam: "f-uthappam", c65: "f-chicken-65", upma: "f-rava-upma", rasam: "f-rasam",
  banana: "f-banana", salad: "f-green-salad-mixed",
};
const TODAY = [["coffee", 1, "07:50"], ["idli", 2, "07:55"], ["banana", 1, "08:00"], ["tea", 1, "09:20"]];
// the six days before today, oldest first ("2 x" = two of it)
const DAYS = [
  "upma, coffee, salad, banana, chutney, biryani, curd, tea, vada",
  "2 idli, coffee, c65, rasam, banana, chapati, salad, tea",
  "dosa, 2 coffee, 2 chapati, banana, chutney, biryani, dal, idli, vada",
  "tea, banana, coffee, salad, c65, curd, dal, dosa, chutney",
  "2 dosa, 2 coffee, 2 chapati, salad, vada, banana, tea",
  "upma, tea, 2 idli, c65, curd, banana, rasam, chutney, sambar",
];

export async function seedDemo(store, { reset, today, newLine, plateFood }) {
  const has = store.allEntries().length;
  if (has && !reset) return;
  for (const e of store.allEntries()) store.deleteEntry(e.id);
  store.kv.set("goals", { kcal: 2100, p: 110, c: 230, f: 82, water: 8 });
  store.kv.set("plateQuick", [ID.idli, ID.dosa, ID.coffee, ID.sambar, ID.vada]);
  const add = (date, key, qty, time) => store.addEntry(newLine({ food: plateFood(ID[key]), qty, time }, date));
  for (const [k, q, t] of TODAY) add(today, k, q, t);
  DAYS.forEach((list, i) => {
    const date = shift(today, i - 6);
    const items = list.split(", ");
    items.forEach((it, j) => {
      const m = /^(\d) (.+)$/.exec(it);
      const mins = Math.round(7.5 * 60 + (j * (13.5 * 60)) / Math.max(1, items.length - 1)); // 7:30 … 21:00
      add(date, m ? m[2] : it, m ? +m[1] : 1, `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`);
    });
  });
}
function shift(ds, n) { const d = new Date(ds + "T12:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
