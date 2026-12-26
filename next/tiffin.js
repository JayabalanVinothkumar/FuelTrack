// The tiffin box: an enamel lid with a face, and three steel tiers that fill with protein, carbs and fat.
// The lid is its mouth. It lifts, the food drops in, it claps shut.
import { Spring, RM } from "./motion.js";

let n = 0;
const TIERS = [["p", 112], ["c", 154], ["f", 196]];
const art = (id) => `
<svg viewBox="-12 -8 224 268" aria-hidden="true">
  <defs>
    <linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="#AEB6BE"/><stop offset=".16" stop-color="#F5F7F8"/><stop offset=".55" stop-color="#D5DAdf"/><stop offset=".86" stop-color="#EEF1F3"/><stop offset="1" stop-color="#9DA6AF"/></linearGradient>
    <linearGradient id="${id}l" x1="0" x2="1"><stop offset="0" stop-color="#E2481F"/><stop offset=".25" stop-color="#FF7A4A"/><stop offset=".8" stop-color="#F75F2E"/><stop offset="1" stop-color="#CF3C16"/></linearGradient>
    ${TIERS.map(([k, y]) => `<clipPath id="${id}${k}"><rect x="54" y="${y + 8}" width="92" height="24" rx="12"/></clipPath>`).join("")}
  </defs>
  <ellipse class="shade" cx="100" cy="250" rx="66" ry="7"/>
  <g data-p="body">
    <path d="M30 226V66C30 22 58 4 100 4s70 18 70 62v160" fill="none" stroke="#8D97A1" stroke-width="9" stroke-linecap="round"/>
    <path d="M30 226V66C30 22 58 4 100 4s70 18 70 62v160" fill="none" stroke="#DDE2E6" stroke-width="3.5" stroke-linecap="round"/>
    <rect x="78" y="-3" width="44" height="14" rx="7" fill="#F4A92B"/>
    <ellipse cx="74" cy="243" rx="19" ry="9" fill="#CF3C16"/><ellipse cx="126" cy="243" rx="19" ry="9" fill="#CF3C16"/>
    <g data-p="armL"><path d="M34 146q-20 8-22 30" fill="none" stroke="#8D97A1" stroke-width="8" stroke-linecap="round"/><circle cx="12" cy="180" r="11" fill="#F75F2E"/></g>
    <g data-p="armR"><path d="M166 146q20 8 22 30" fill="none" stroke="#8D97A1" stroke-width="8" stroke-linecap="round"/><circle cx="188" cy="180" r="11" fill="#F75F2E"/></g>
    <path d="M46 120V88q0-12 12-12h84q12 0 12 12v32z" fill="#541B22"/><ellipse cx="100" cy="112" rx="34" ry="13" fill="#E8596A"/>
    ${TIERS.map(([k, y]) => `
      <rect x="40" y="${y}" width="120" height="41" rx="9" fill="url(#${id}s)"/><rect x="40" y="${y + 36}" width="120" height="5" rx="2.5" fill="#7E8892" opacity=".35"/>
      <rect x="54" y="${y + 8}" width="92" height="24" rx="12" fill="#2B2A3A"/>
      <g clip-path="url(#${id}${k})"><path data-f="${k}" d="M40 0q15-5 30 0t30 0 30 0 30 0 30 0V40H40z" class="fill-${k}"/><rect x="62" y="${y + 11}" width="22" height="4" rx="2" fill="#fff" opacity=".45"/></g>`).join("")}
    <rect x="25" y="104" width="13" height="24" rx="5" fill="#F4A92B"/><rect x="162" y="104" width="13" height="24" rx="5" fill="#F4A92B"/>
    <g data-p="lid">
      <circle cx="100" cy="38" r="10" fill="#F4A92B"/>
      <path d="M38 104V88Q38 42 100 42t62 46v16q0 8-8 8H46q-8 0-8-8z" fill="url(#${id}l)"/>
      <path d="M52 78q6-22 30-27" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".45"/>
      <path d="M38 101h124v3q0 8-8 8H46q-8 0-8-8z" fill="#B93312" opacity=".55"/>
      <ellipse cx="60" cy="91" rx="8" ry="5" fill="#FFB199"/><ellipse cx="140" cy="91" rx="8" ry="5" fill="#FFB199"/>
      <g data-p="open"><g data-p="eyes"><circle cx="80" cy="76" r="14" fill="#fff"/><circle cx="120" cy="76" r="14" fill="#fff"/>
        <g data-p="look"><circle cx="80" cy="77" r="7.5" fill="#241A2B"/><circle cx="120" cy="77" r="7.5" fill="#241A2B"/><circle cx="83" cy="74" r="2.6" fill="#fff"/><circle cx="123" cy="74" r="2.6" fill="#fff"/></g></g></g>
      <path data-p="shut" d="M68 79q12-14 24 0M108 79q12-14 24 0" fill="none" stroke="#241A2B" stroke-width="5" stroke-linecap="round" visibility="hidden"/>
      <path d="M91 91q9 9 18 0" fill="none" stroke="#241A2B" stroke-width="4" stroke-linecap="round"/>
    </g>
  </g>
</svg>`;

export class Tiffin {
  constructor(el, label = "Your tiffin box") {
    this.el = el; el.classList.add("tiffin"); el.innerHTML = art("t" + ++n);
    el.setAttribute("aria-label", label);
    const q = (p) => el.querySelector(`[data-p="${p}"]`);
    const set = (node, t) => node.setAttribute("transform", t);
    const body = q("body"), lid = q("lid"), look = q("look"), eyes = q("eyes"), L = q("armL"), R = q("armR");
    this.shutEyes = q("shut"); this.openEyes = q("open");
    const pose = () => { const s = this.squash?.v ?? 0, t = this.tilt?.v ?? 0; set(body, `rotate(${t} 100 248) translate(100 248) scale(${1 + s * 0.6} ${1 - s}) translate(-100 -248)`); };
    this.squash = new Spring(0, pose, { time: 0.34, bounce: 0.55 });
    this.tilt = new Spring(0, pose, { time: 0.5, bounce: 0.6 });
    this.lid = new Spring(0, (v) => set(lid, `translate(${v * 5} ${-Math.max(-0.06, v) * 34}) rotate(${-v * 13} 44 108)`), { time: 0.26, bounce: 0.35 });
    this.arms = new Spring(0, (v) => { set(L, `rotate(${v * 118} 34 146)`); set(R, `rotate(${-v * 118} 166 146)`); }, { time: 0.36, bounce: 0.45 });
    this.lx = new Spring(0, () => set(look, `translate(${this.lx.v} ${this.ly?.v ?? 0})`), { time: 0.25, bounce: 0.1 });
    this.ly = new Spring(0, () => set(look, `translate(${this.lx.v} ${this.ly.v})`), { time: 0.25, bounce: 0.1 });
    this.blinkS = new Spring(1, (v) => set(eyes, `translate(0 76) scale(1 ${Math.max(0.06, v)}) translate(0 -76)`), { time: 0.14, bounce: 0 });
    this.fill = {};
    for (const [k, y] of TIERS) {
      const f = el.querySelector(`[data-f="${k}"]`);
      this.fill[k] = new Spring(0, (v) => set(f, `translate(0 ${y + 36 - Math.max(0, v) * 30})`), { time: 0.6, bounce: 0.4 }).jump(0);
    }
    this.chews = 0; this.idle();
  }
  get visible() { return !document.hidden && this.el.offsetParent !== null; }
  idle() {
    if (RM) return;
    setTimeout(() => {
      if (!this.el.isConnected && this.wasOn) return;
      this.wasOn = this.el.isConnected;
      if (this.visible) { this.blinkS.to(0); setTimeout(() => this.blinkS.to(1), 90); if (Math.random() < 0.35) this.glance((Math.random() - 0.5) * 9, 0, 900); }
      this.idle();
    }, 2600 + Math.random() * 3200);
  }
  /** parts of the day's goal, 0 to 1 */
  fills(p, c, f, jump) { for (const [k, v] of [["p", p], ["c", c], ["f", f]]) { const x = Math.min(1, v || 0) * (v > 0 ? 0.92 : 1) + (v > 0 ? 0.08 : 0); jump ? this.fill[k].jump(x) : this.fill[k].to(x); } }
  glance(x, y, ms = 500) { this.lx.to(x); this.ly.to(y); clearTimeout(this.gt); this.gt = setTimeout(() => { this.lx.to(0); this.ly.to(0); }, ms); }
  lookAt(rect, ms) {
    const r = this.el.getBoundingClientRect(), dx = rect.left + rect.width / 2 - r.left - r.width / 2, dy = rect.top + rect.height / 2 - r.top - r.height * 0.3, d = Math.hypot(dx, dy) || 1;
    this.glance((dx / d) * 5, (dy / d) * 5, ms);
  }
  happy(on) { this.shutEyes.setAttribute("visibility", on ? "visible" : "hidden"); this.openEyes.setAttribute("visibility", on ? "hidden" : "visible"); }
  /** where food should land */
  mouth() { const r = this.el.getBoundingClientRect(), w = r.width * 0.24; return { left: r.left + r.width / 2 - w / 2, top: r.top + r.height * 0.4 - w / 2, width: w, height: w }; }
  openWide() { this.chews++; clearTimeout(this.ht); this.happy(false); this.lid.to(1); this.arms.to(0.55); }
  gulp() {
    this.chews = Math.max(0, this.chews - 1);
    this.squash.kick(3.4);
    if (this.chews) return; // more food is on its way: stay open
    this.lid.to(0, -9); this.happy(true); this.arms.to(1);
    this.ht = setTimeout(() => { this.happy(false); this.arms.to(0); }, 850);
  }
  hop() { this.squash.kick(3); this.tilt.kick(Math.random() < 0.5 ? 90 : -90); this.happy(true); this.arms.to(1); clearTimeout(this.ht); this.ht = setTimeout(() => { this.happy(false); this.arms.to(0); }, 700); }
}
