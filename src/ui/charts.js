// Small hand-drawn SVG charts that match the app's ink/paper palette and animate in.
import { h } from "./dom.js";
import { esc, r0, r1 } from "../core/util.js";

const svg = (w, hgt, inner) => h("div", { class: "chart", html: `<svg viewBox="0 0 ${w} ${hgt}" width="100%" preserveAspectRatio="none">${inner}</svg>` });

/** Rounded bars against a dashed goal line. vals: [{x, y}] */
export function barChart(vals, goal, { height = 150 } = {}) {
  const W = 340, P = 4, base = height - 20;
  const mx = Math.max(goal * 1.2, ...vals.map((v) => v.y), 1);
  const bw = (W - P * 2) / vals.length;
  const Y = (v) => base - (base - 8) * (v / mx);
  const bars = vals.map((v, i) => {
    const x = P + i * bw + bw * 0.2, w = bw * 0.6, y = Y(v.y), hh = Math.max(0, base - y);
    const col = !v.y ? "var(--hair)" : v.y > goal ? "var(--over)" : "var(--good)";
    return `<rect class="grow-bar" style="animation-delay:${i * 18}ms" x="${x}" y="${v.y ? y : base - 3}" width="${w}" height="${v.y ? hh : 3}" rx="${Math.min(6, w / 2)}" fill="${col}" opacity="${v.y ? 0.9 : 1}"/>`
      + (vals.length <= 14 ? `<text x="${x + w / 2}" y="${height - 4}" text-anchor="middle">${esc(v.x)}</text>` : "");
  }).join("");
  return svg(W, height, `<line x1="0" x2="${W}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="var(--ink-3)" stroke-dasharray="3 5"/>${bars}`);
}

/** Smooth line with soft area fill. pts: [{x, y}] */
export function lineChart(pts, { height = 150, goal = null } = {}) {
  if (pts.length < 2) return h("div", { class: "empty-chart" }, pts.length ? "One more weigh-in and the trend appears." : "Log your weight to see the trend.");
  const W = 340, L = 30, R = 6, T = 10, B = 20;
  const ys = pts.map((p) => p.y).concat(goal != null ? [goal] : []);
  let mn = Math.min(...ys), mx = Math.max(...ys); if (mx - mn < 1) { mx += 0.5; mn -= 0.5; }
  const pad = (mx - mn) * 0.12; mn -= pad; mx += pad;
  const X = (i) => L + ((W - L - R) * i) / (pts.length - 1), Y = (v) => T + (height - T - B) * (1 - (v - mn) / (mx - mn));
  // Catmull-Rom → Bézier for a gentle curve
  let d = `M${X(0)},${Y(pts[0].y)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = X(i) + (X(i + 1) - X(Math.max(0, i - 1))) / 6, c1y = Y(p1.y) + (Y(p2.y) - Y(p0.y)) / 6;
    const c2x = X(i + 1) - (X(Math.min(pts.length - 1, i + 2)) - X(i)) / 6, c2y = Y(p2.y) - (Y(p3.y) - Y(p1.y)) / 6;
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${X(i + 1)},${Y(p2.y)}`;
  }
  const area = `${d} L${X(pts.length - 1)},${height - B} L${X(0)},${height - B} Z`;
  const ticks = [mn + pad, (mn + mx) / 2, mx - pad].map((v) => `<text x="0" y="${Y(v) + 3}">${r1(v)}</text>`).join("");
  const last = pts[pts.length - 1];
  return svg(W, height, `<defs><linearGradient id="wfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--protein)" stop-opacity=".28"/><stop offset="1" stop-color="var(--protein)" stop-opacity="0"/></linearGradient></defs>
    ${ticks}${goal != null ? `<line x1="${L}" x2="${W}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="var(--good)" stroke-dasharray="3 5"/>` : ""}
    <path d="${area}" fill="url(#wfill)"/><path class="draw-line" d="${d}" fill="none" stroke="var(--protein)" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="${X(pts.length - 1)}" cy="${Y(last.y)}" r="4.5" fill="var(--protein)" stroke="var(--paper)" stroke-width="2"/>
    <text x="${L}" y="${height - 4}">${esc(pts[0].x)}</text><text x="${W}" y="${height - 4}" text-anchor="end">${esc(last.x)}</text>`);
}

/** Labelled macro progress bar. */
export function meter(label, v, goal, color, unit = "g") {
  return h("div", { class: "macro" },
    h("div", { class: "mrow" }, h("span", {}, label), h("span", { class: "num" }, `${r0(v).toLocaleString()} / ${r0(goal).toLocaleString()} ${unit}`)),
    h("div", { class: "bar" }, h("i", { style: { width: Math.min(100, (v / (goal || 1)) * 100) + "%", background: color } })));
}
