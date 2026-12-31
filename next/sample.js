// Only for the shared preview, which has no camera and no AI: one example picture and what a scan of it would say.
const imgs = ["idli", "sambar", "coconut-chutney"].map((n) => { const i = new Image(); i.src = `food/${n}.webp`; return i; });
await Promise.all(imgs.map((i) => i.decode().catch(() => {})));
let made = "";
export function photo() {
  if (made) return made; const c = document.createElement("canvas"); c.width = 720; c.height = 1180; const g = c.getContext("2d"), bg = g.createRadialGradient(360, 560, 60, 360, 590, 700);
  bg.addColorStop(0, "#5a3a26"); bg.addColorStop(1, "#170d08"); g.fillStyle = bg; g.fillRect(0, 0, 720, 1180); g.shadowColor = "#000a"; g.shadowBlur = 40; g.shadowOffsetY = 18;
  g.fillStyle = "#e9e4da"; g.beginPath(); g.arc(360, 590, 318, 0, 7); g.fill(); g.shadowBlur = 0; g.shadowOffsetY = 0; g.fillStyle = "#f7f4ee"; g.beginPath(); g.arc(360, 590, 268, 0, 7); g.fill(); g.shadowBlur = 18; g.shadowOffsetY = 10;
  g.drawImage(imgs[0], 130, 490, 300, 300); g.drawImage(imgs[1], 340, 370, 230, 230); g.drawImage(imgs[2], 410, 620, 170, 170); return (made = c.toDataURL("image/jpeg", 0.85));
}
export const meal = { title: "Idli with sambar", sure: 92, items: [
  { name: "Idli", amount: 80, unit: "g", portion: "2 pieces", kcal: 106, p: 3.2, c: 22, f: 0.6, x: 34, y: 54 }, { name: "Sambar", amount: 200, unit: "g", portion: "1 bowl", kcal: 130, p: 6, c: 18, f: 3.6, x: 64, y: 41 },
  { name: "Coconut chutney", amount: 40, unit: "g", portion: "2 tbsp", kcal: 76, p: 1.4, c: 3.4, f: 6.6, check: true, x: 70, y: 60 }] };
export const label = { name: "Masala oats", unit: "g", kcal: 372, p: 11.5, c: 62, f: 7.2, servingG: 40 };
