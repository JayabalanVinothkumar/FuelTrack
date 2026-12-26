// Plate's view of the food list: FuelTrack's 281 foods, with a short display name, a portion word
// ("2 pieces") and, for 19 dishes, a studio picture.
import { FOODS, foodById, dishKey, scale } from "../studio/src/data/foods.js";

// id → [short name, art file, singular, plural]
const ART = {
  "f-idli": ["Idli", "idli", "piece", "pieces"],
  "f-masala-dosa": ["Masala dosa", "masala-dosa", "dosa", "dosas"],
  "f-filter-coffee-milk-sugar": ["Filter coffee", "filter-coffee", "tumbler", "tumblers"],
  "f-sambar": ["Sambar", "sambar", "bowl", "bowls"],
  "f-medu-vada": ["Medu vada", "medu-vada", "piece", "pieces"],
  "f-coconut-chutney": ["Coconut chutney", "coconut-chutney", "portion", "portions"],
  "f-chicken-biryani-dindigul-ambur": ["Chicken biryani", "chicken-biryani", "plate", "plates"],
  "f-curd-rice": ["Curd rice", "curd-rice", "bowl", "bowls"],
  "f-indian-tea-full-milk-2-tsp-sugar": ["Milk tea", "milk-tea", "cup", "cups"],
  "f-chapati-roti": ["Chapati", "chapati", "piece", "pieces"],
  "f-dal-lentil-curry": ["Dal", "dal", "bowl", "bowls"],
  "f-uthappam": ["Uttapam", "uttapam", "piece", "pieces"],
  "f-chicken-65": ["Chicken 65", "chicken-65", "portion", "portions"],
  "f-rava-upma": ["Upma", "upma", "bowl", "bowls"],
  "f-rasam": ["Rasam", "rasam", "bowl", "bowls"],
  "f-banana": ["Banana", "banana", "medium", "medium"],
  "f-green-salad-mixed": ["Green salad", "green-salad", "bowl", "bowls"],
  "f-sambar-rice": ["Sambar rice", "sambar-rice", "plate", "plates"],
  "f-prawn-thokku": ["Prawn thokku", "prawn-thokku", "portion", "portions"],
};
export const ART_IDS = Object.keys(ART);
export const DEFAULT_QUICK = ["f-idli", "f-masala-dosa", "f-filter-coffee-milk-sugar", "f-sambar", "f-medu-vada"];

const tidy = (n) => n.replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+–.*$/, "").trim();
/** One food as Plate uses it. */
export function plateFood(id) {
  const f = foodById(id);
  if (!f) return null;
  const a = ART[id];
  const sg = f.servingG || 100;
  const one = scale(f, sg);
  const m = /^(\d+(?:\.\d+)?)\s+(.+)$/.exec(f.serving || "");
  const word = a ? [a[2], a[3]] : m ? [m[2], m[2]] : ["serving", "servings"];
  return {
    id, name: a ? a[0] : tidy(f.name), fullName: f.name, art: a ? `food/${a[1]}.webp` : null,
    unit: f.unit, servingG: sg, per: one, // kcal/p/c/f for one portion
    portion(q) {
      if (word[0] === "medium") return `${q} medium`;
      if (m && !a && +m[1] !== 1) return `${q} × ${f.serving}`;
      return `${q} ${q === 1 ? word[0] : word[1]}`;
    },
  };
}
export const ALL = (() => {
  const list = FOODS.map((f) => plateFood(f.id));
  // two foods with the same short name keep their full name so they can be told apart (Dindigul vs Hyderabadi biryani)
  const seen = new Map(); list.forEach((f) => seen.set(f.name, (seen.get(f.name) || 0) + 1));
  list.forEach((f) => { if (seen.get(f.name) > 1 && !f.art) f.name = f.fullName.replace(/\s+–\s+/, ", "); });
  return list.sort((a, b) => a.name.localeCompare(b.name));
})();

/** Art for any diary entry: by food id, else by a matching dish name. */
const BY_DISH = new Map(ART_IDS.map((id) => [dishKey(ART[id][0]), `food/${ART[id][1]}.webp`]));
for (const id of ART_IDS) BY_DISH.set(dishKey(foodById(id).name), `food/${ART[id][1]}.webp`);
export function artFor(e) {
  if (e.foodId && ART[e.foodId]) return `food/${ART[e.foodId][1]}.webp`;
  return BY_DISH.get(e.dish) || BY_DISH.get(dishKey(e.name)) || null;
}
export const groupKey = (e) => e.foodId || dishKey(e.name);
export function displayName(e) { const pf = e.foodId && plateFood(e.foodId); return pf ? pf.name : tidy(e.name); }
