// Numbers whose changed digits roll. Each digit is a clipped column of 0–9 moved with a transform,
// so digits that stay the same never move. Widths follow the font (SF Pro's proportional figures).
const isD = (c) => c >= "0" && c <= "9";
const ctx = document.createElement("canvas").getContext("2d");

export class Roll {
  constructor(el) { this.el = el; this.text = null; el.classList.add("roll"); }
  width(ch) {
    const cs = getComputedStyle(this.el);
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    return ctx.measureText(ch).width + (parseFloat(cs.letterSpacing) || 0);
  }
  set(text, { instant = false } = {}) {
    text = String(text);
    if (text === this.text) return;
    const old = this.text;
    this.text = text;
    this.el.setAttribute("aria-label", text);
    const same = old != null && old.length === text.length && [...text].every((c, i) => isD(c) === isD(old[i]) && (isD(c) || c === old[i]));
    if (!same || instant) return this.build(text, old && !instant ? old : null);
    [...this.el.children].forEach((sp, i) => { if (isD(text[i])) this.place(sp, text[i]); });
  }
  build(text, from) {
    // right-align the old value so digits that keep their place can roll from their old value
    const pad = from ? from.padStart(text.length, " ").slice(-text.length) : null;
    this.el.replaceChildren(...[...text].map((c, i) => {
      const sp = document.createElement("span");
      sp.setAttribute("aria-hidden", "true");
      if (!isD(c)) { sp.className = "ch"; sp.textContent = c; return sp; }
      sp.className = "dg";
      const strip = document.createElement("span");
      strip.className = "strip";
      strip.innerHTML = "0<br>1<br>2<br>3<br>4<br>5<br>6<br>7<br>8<br>9";
      sp.append(strip);
      const start = pad && isD(pad[i]) ? pad[i] : c;
      this.place(sp, start, true);
      if (start !== c) requestAnimationFrame(() => requestAnimationFrame(() => this.place(sp, c)));
      return sp;
    }));
  }
  place(sp, d, instant) {
    const strip = sp.firstChild;
    if (instant) { strip.style.transition = sp.style.transition = "none"; }
    strip.style.transform = `translateY(${-d * 1.2}em)`;
    sp.style.width = this.width(d) + "px";
    if (instant) { void sp.offsetWidth; strip.style.transition = sp.style.transition = ""; }
  }
}
