// Cut-out pipeline for generated dish images.
// - matte(): removes a plain studio background (models without native transparency)
// - normalize(): crops to the dish and re-centres it with consistent padding, so every tile is framed alike
// Works on a 2D canvas; ~20 ms on a phone for 512×512.

const SIZE = 512;

export function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
}
function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

/** Remove a near-uniform background connected to the image border. Returns a canvas with alpha. */
export function matte(img) {
  const c = canvas(SIZE, SIZE), g = c.getContext("2d", { willReadFrequently: true });
  const s = Math.min(SIZE / img.width, SIZE / img.height);
  const w = Math.round(img.width * s), h = Math.round(img.height * s);
  c.width = w; c.height = h;
  g.drawImage(img, 0, 0, w, h);
  const id = g.getImageData(0, 0, w, h), d = id.data, N = w * h;

  // background colour = median of the outer border
  const rs = [], gs = [], bs = [];
  for (let x = 0; x < w; x += 2) for (const y of [0, 1, h - 2, h - 1]) { const i = (y * w + x) * 4; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
  for (let y = 0; y < h; y += 2) for (const x of [0, 1, w - 2, w - 1]) { const i = (y * w + x) * 4; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
  const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
  const br = med(rs), bg = med(gs), bb = med(bs);
  const bY = 0.299 * br + 0.587 * bg + 0.114 * bb;

  // distance: chroma-weighted so soft grey shadows count as background
  const dist = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    const i = p * 4, r = d[i], gg = d[i + 1], b = d[i + 2];
    const Y = 0.299 * r + 0.587 * gg + 0.114 * b;
    const cr = (r - Y) - (br - bY), cb = (b - Y) - (bb - bY), cg = (gg - Y) - (bg - bY);
    const dy = Y - bY;
    dist[p] = Math.sqrt(0.18 * dy * dy * (dy < 0 ? 1 : 0.6) + 2.2 * (cr * cr + cb * cb + cg * cg));
  }
  const LO = 10, HI = 34;
  const alpha = new Float32Array(N).fill(1);
  const seen = new Uint8Array(N);
  const q = new Int32Array(N); let qh = 0, qt = 0;
  const push = (p) => { if (!seen[p] && dist[p] < HI) { seen[p] = 1; q[qt++] = p; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (qh < qt) {
    const p = q[qh++], x = p % w, y = (p / w) | 0;
    const t = (dist[p] - LO) / (HI - LO);
    alpha[p] = t <= 0 ? 0 : t * t * (3 - 2 * t);
    if (x > 0) push(p - 1); if (x < w - 1) push(p + 1); if (y > 0) push(p - w); if (y < h - 1) push(p + w);
  }
  // 3×3 feather to avoid jaggies
  const a2 = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s2 = 0, n = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const xx = x + ox, yy = y + oy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      s2 += alpha[yy * w + xx]; n++;
    }
    a2[y * w + x] = Math.min(alpha[y * w + x], s2 / n + 0.15);
  }
  // write alpha + despill (remove background colour bleeding into soft edges)
  for (let p = 0; p < N; p++) {
    const a = a2[p], i = p * 4;
    if (a < 0.999 && a > 0.02) {
      d[i] = clamp((d[i] - (1 - a) * br) / a); d[i + 1] = clamp((d[i + 1] - (1 - a) * bg) / a); d[i + 2] = clamp((d[i + 2] - (1 - a) * bb) / a);
    }
    d[i + 3] = Math.round(a * 255);
  }
  g.putImageData(id, 0, 0);
  return c;
}
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Crop to visible pixels and centre in a square with even padding. */
export function normalize(src, pad = 0.09) {
  const w = src.width, h = src.height;
  const g = src.getContext("2d", { willReadFrequently: true });
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return src;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const out = canvas(SIZE, SIZE), o = out.getContext("2d");
  const inner = SIZE * (1 - pad * 2);
  const s = Math.min(inner / bw, inner / bh);
  const dw = bw * s, dh = bh * s;
  o.imageSmoothingQuality = "high";
  // sit slightly below centre so the contact shadow has room, like a product shot
  o.drawImage(src, x0, y0, bw, bh, (SIZE - dw) / 2, (SIZE - dh) / 2 + SIZE * 0.02, dw, dh);
  return out;
}

/** Image element (already transparent) → canvas. */
export function toCanvas(img) {
  const c = canvas(img.width, img.height); c.getContext("2d").drawImage(img, 0, 0); return c;
}
export const toBlob = (c) => new Promise((r) => c.toBlob(r, "image/png"));

/** Offline / no-generator fallback: the dish emoji rendered large as a studio subject (transparent cut-out). */
export function fallbackArt(emoji) {
  const c = canvas(SIZE, SIZE), g = c.getContext("2d");
  g.font = `340px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(emoji, SIZE / 2, SIZE / 2 + 10);
  return normalize(c, 0.14);
}
