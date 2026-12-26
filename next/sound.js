// Small tones, made on the phone (no audio files). Every food has its own note, so the same food always sounds the same.
// The notes are the five of raga Mohanam (Sa Ri Ga Pa Dha), which sound good in any order.
let ctx = null, out = null, enabled = true;
const SCALE = [0, 2, 4, 7, 9];
const hz = (step) => 523.25 * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);

export const setSound = (on) => { enabled = on; };
/** Browsers only let sound start from a touch, so this is called on the first one. */
export function wake() {
  if (!enabled) return;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
    }
    if (ctx.state !== "running") ctx.resume().catch(() => {});
  } catch { ctx = null; }
}
function tone(freq, { at = 0, len = 0.16, vol = 0.2, type = "sine", to = freq } = {}) {
  if (!enabled || !ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
/** a spoon touching steel: the note and one short bright overtone */
const ting = (f, o = {}) => { tone(f, { len: 0.22, vol: 0.18, ...o }); tone(f * 2.76, { len: 0.06, vol: 0.05, at: o.at || 0 }); };

const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
export const noteOf = (id) => hash(id) % 8;
export const play = {
  food: (id) => { const n = noteOf(id); ting(hz(n)); ting(hz(n + 2), { at: 0.07, vol: 0.12 }); },
  unfood: (id) => { const n = noteOf(id); ting(hz(n)); tone(hz(n - 3), { at: 0.07, len: 0.12, vol: 0.12 }); },
  pick: (i = 0) => ting(hz(i), { vol: 0.13 }),
  step: (n) => ting(hz(Math.min(12, n)), { vol: 0.13 }),
  tick: () => tone(1568, { len: 0.018, vol: 0.05, type: "triangle" }),
  foot: (n) => tone(n % 2 ? 210 : 175, { len: 0.045, vol: 0.12, type: "triangle", to: 120 }),
  eat: () => { tone(190, { len: 0.05, vol: 0.2, type: "triangle" }); tone(420, { at: 0.07, len: 0.12, vol: 0.2, to: 170 }); },
  water: (n) => { tone(360 + n * 38, { len: 0.11, vol: 0.2, to: 760 + n * 60 }); tone(900 + n * 60, { at: 0.09, len: 0.07, vol: 0.08 }); },
  open: () => tone(300, { len: 0.09, vol: 0.12, to: 440 }),
  close: () => tone(440, { len: 0.09, vol: 0.1, to: 300 }),
  hello: () => [0, 2, 3].forEach((n, i) => ting(hz(n), { at: i * 0.08, vol: 0.12 })),
  done: () => [0, 2, 3, 5].forEach((n, i) => ting(hz(n), { at: i * 0.07, vol: 0.14 })),
};
