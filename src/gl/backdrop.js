// Ambient backdrop: a slow, living mesh gradient with paper grain.
// Its warmth follows how full the day is; transitions send a soft refraction ripple through it.
import { context, program, NOISE } from "./gl.js";

const FS = `
varying vec2 uv;
uniform vec2 res; uniform float t, warmth, dark, rippleT; uniform vec2 rippleC;
${NOISE}
vec3 blob(vec2 p, vec2 c, float r, vec3 col){ float d = length(p-c); return col * exp(-d*d/(r*r)); }
void main(){
  vec2 p = uv; float asp = res.x/res.y; p.x *= asp;
  // refraction ripple (transitions)
  if(rippleT > 0. && rippleT < 1.){
    vec2 rc = rippleC; rc.x *= asp;
    float d = length(p-rc), r = rippleT*1.6, w = .18;
    float ring = exp(-pow((d-r)/w,2.)) * (1.-rippleT);
    p += normalize(p-rc+1e-4) * ring * .06;
  }
  float tt = t*.035;
  vec2 q = p + .18*vec2(fbm(p*1.3+tt), fbm(p*1.3-tt+4.));
  vec3 paper = mix(vec3(.957,.945,.925), vec3(.055,.059,.071), dark);
  vec3 peach = mix(vec3(.98,.84,.74), vec3(.98,.72,.52), warmth);
  vec3 sage  = mix(vec3(.84,.90,.84), vec3(.90,.88,.76), warmth);
  vec3 lav   = mix(vec3(.88,.87,.97), vec3(.97,.82,.80), warmth);
  vec3 butter= vec3(.98,.92,.76);
  if(dark > .5){ peach*=.22; sage*=.18; lav*=.26; butter*=.16; }
  vec3 c = paper;
  float k = .55;
  c = mix(c, peach,  .85*k*exp(-pow(length(q-vec2(.25*asp+.12*sin(tt*3.), .82)),2.)/.18));
  c = mix(c, lav,    .80*k*exp(-pow(length(q-vec2(.85*asp+.10*cos(tt*2.3), .70)),2.)/.20));
  c = mix(c, sage,   .75*k*exp(-pow(length(q-vec2(.70*asp, .18+.08*sin(tt*2.7))),2.)/.22));
  c = mix(c, butter, .55*k*exp(-pow(length(q-vec2(.15*asp, .25)),2.)/.15));
  // fine paper grain + vignette
  c += (hash(uv*res + t) - .5) * .022;
  c *= 1. - .06*pow(length(uv-.5)*1.3, 2.);
  gl_FragColor = vec4(c, 1.);
}`;

export function createBackdrop(canvas) {
  const gl = context(canvas, { alpha: false });
  if (!gl) { canvas.style.background = "var(--paper)"; return { setWarmth() {}, ripple() {}, setDark() {} }; }
  const prog = program(gl, FS).use();
  const scale = 0.33; // it's blurry by design: render small, upscale for free
  let warmth = 0, targetWarmth = 0, dark = matchMedia("(prefers-color-scheme: dark)").matches ? 1 : 0;
  let ripple = null, running = true;
  const t0 = performance.now();

  function resize() {
    const w = Math.max(2, Math.round(innerWidth * scale)), h = Math.max(2, Math.round(innerHeight * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  }
  let lastDraw = 0;
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    // idle at ~30fps; full rate while rippling
    if (!ripple && now - lastDraw < 33) return;
    lastDraw = now;
    resize();
    warmth += (targetWarmth - warmth) * 0.04;
    let rt = 0;
    if (ripple) { rt = (now - ripple.start) / 900; if (rt >= 1) { ripple = null; rt = 0; } }
    prog.set("res", canvas.width, canvas.height).set("t", (now - t0) / 1000).set("warmth", warmth).set("dark", dark)
      .set("rippleT", rt).set("rippleC", ripple ? ripple.x : 0.5, ripple ? 1 - ripple.y : 0.5).draw();
  }
  requestAnimationFrame(frame);
  document.addEventListener("visibilitychange", () => { running = !document.hidden; if (running) requestAnimationFrame(frame); });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => (dark = e.matches ? 1 : 0));
  return {
    setWarmth(v) { targetWarmth = Math.max(0, Math.min(1, v)); },
    ripple(x, y) { ripple = { x: x / innerWidth, y: y / innerHeight, start: performance.now() }; },
  };
}
