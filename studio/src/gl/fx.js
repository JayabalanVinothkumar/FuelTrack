// Shared offscreen WebGL renderer for small effects drawn into many 2D canvases:
//  - shimmer: "developing" caustics while a dish image is being generated
//  - reveal:  polaroid-style noise dissolve with a glowing rim when the image arrives
//  - orb:     the companion's breathing, liquid orb
// One GL context serves everything (iOS limits live contexts), results are blitted with drawImage.
import { context, program, NOISE, hexRGB } from "./gl.js";

const SHIMMER = `
varying vec2 uv; uniform float t, seed; uniform vec3 a, b;
${NOISE}
void main(){
  vec2 p = uv-.5; p.y += .03;
  float m = smoothstep(.40,.18,length(p*vec2(1.,1.25)));          // soft dish-shaped mask
  vec2 q = p*3.2 + seed;
  float w = fbm(q + vec2(t*.25, -t*.18));
  float c = fbm(q*1.7 + w*2.2 - t*.12);
  float caust = pow(1.-abs(sin((c+w)*6.2831 + t)), 6.);              // bright caustic filaments
  vec3 col = mix(b, a, c) + caust*.55;
  float sweep = smoothstep(.0,.25, 1.-abs(fract(uv.x*.7+uv.y*.4 - t*.35)*2.-1.)); // passing sheen
  col += sweep*.12;
  gl_FragColor = vec4(col*m*.92, m*.92);
}`;

const REVEAL = `
varying vec2 uv; uniform float prog, t; uniform vec3 a; uniform sampler2D img;
${NOISE}
void main(){
  vec2 st = vec2(uv.x, 1.-uv.y);
  float s = mix(.94, 1., smoothstep(0.,1.,prog));                     // settle from slightly small
  st = (st-.5)/s+.5;
  float n = fbm(st*5.5) * .75 + (1.-length(st-.55))*.35;              // dissolve from the centre out
  float th = prog*1.25 - .1;
  float k = smoothstep(th-.10, th, n);
  float vis = 1.-k;
  float ca = (1.-prog)*.012;                                          // chromatic split fading out
  vec4 c = texture2D(img, st);
  float r = texture2D(img, st+vec2(ca,0.)).r, bl = texture2D(img, st-vec2(ca,0.)).b;
  c.rgb = vec3(r, c.g, bl) * c.a / max(c.a, .001) * c.a;
  float rim = exp(-pow((n-th)/.035,2.)) * step(.02, texture2D(img, st).a) * (1.-prog);
  vec3 glow = mix(a, vec3(1.), .6) * rim * 1.4;
  gl_FragColor = vec4(c.rgb*vis + glow*c.a, c.a*vis + rim*.6*c.a);
}`;

const ORB = `
varying vec2 uv; uniform float t, energy, flash; uniform vec3 a, b;
${NOISE}
void main(){
  vec2 p = (uv-.5)*2.;
  float ang = atan(p.y,p.x);
  float wob = (.05 + .09*energy) * (sin(ang*3.+t*2.1)*.5 + sin(ang*5.-t*3.3)*.35 + fbm(vec2(ang*1.5, t*.8))*.6 - .3);
  float r = .70 + wob;
  float d = length(p);
  float body = smoothstep(r, r-.035, d);
  vec2 q = p*1.4 + vec2(fbm(p*2.+t*.3), fbm(p*2.-t*.25));
  vec3 col = mix(a, b, smoothstep(.2,.9, fbm(q*1.5 + t*.2)));
  col += vec3(.95,.8,1.)*pow(max(0., 1.-length(p-vec2(-.28,.32))*1.6), 3.)*.9;   // specular
  float fres = smoothstep(r-.25, r, d);                                         // glassy rim
  col = mix(col, vec3(1.), fres*.35);
  col += flash*.35;
  float halo = exp(-pow(max(0.,d-r)/.18,2.)) * (.18+.3*energy);
  vec3 outc = col*body + mix(a,b,.5)*halo*(1.-body);
  gl_FragColor = vec4(outc, max(body, halo*.8));
}`;

let gl, glCanvas, P, tex, texImg = null;
const jobs = new Map(); // canvas -> job
let raf = 0;

function init() {
  if (gl !== undefined) return !!gl;
  glCanvas = document.createElement("canvas");
  glCanvas.width = glCanvas.height = 256;
  gl = context(glCanvas, { preserveDrawingBuffer: true });
  if (!gl) return false;
  P = { shimmer: program(gl, SHIMMER), reveal: program(gl, REVEAL), orb: program(gl, ORB) };
  tex = gl.createTexture();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return true;
}

function loop(now) {
  raf = 0;
  if (!jobs.size) return;
  for (const [cv, job] of jobs) {
    if (!cv.isConnected) { jobs.delete(cv); job.done?.(); continue; }
    const w = cv.width, h = cv.height;
    const S = job.type === "orb" ? 128 : 256;
    if (glCanvas.width !== S) { glCanvas.width = glCanvas.height = S; }
    gl.viewport(0, 0, S, S);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const t = (now - job.t0) / 1000;
    if (job.type === "shimmer") {
      P.shimmer.use().set("t", t).set("seed", job.seed).set("a", ...job.a).set("b", ...job.b).draw();
    } else if (job.type === "reveal") {
      const prog = Math.min(1, t / job.dur);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (texImg !== job.img) { // shared texture: re-upload only when a different image is drawn
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, job.img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        texImg = job.img;
      }
      P.reveal.use().seti("img", 0).set("prog", easeOut(prog)).set("t", t).set("a", ...job.a).draw();
      if (prog >= 1) { jobs.delete(cv); job.done?.(); }
    } else if (job.type === "orb") {
      job.energy += ((job.target ?? 0) - job.energy) * 0.06;
      job.flash *= 0.9;
      P.orb.use().set("t", t).set("energy", job.energy).set("flash", job.flash).set("a", ...job.a).set("b", ...job.b).draw();
    }
    const g = cv.getContext("2d");
    g.clearRect(0, 0, w, h);
    g.drawImage(glCanvas, 0, 0, w, h);
  }
  if (jobs.size) raf = requestAnimationFrame(loop);
}
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };

/** Start a developing shimmer on a canvas. */
export function shimmer(canvas, palette) {
  if (!init()) return;
  jobs.set(canvas, { type: "shimmer", t0: performance.now(), seed: Math.random() * 10, a: hexRGB(palette[0]), b: hexRGB(palette[1]) });
  kick();
}
/** Dissolve an image into a canvas. Resolves when finished. */
export function reveal(canvas, img, palette, dur = 1.1) {
  if (!init()) return Promise.resolve();
  return new Promise((done) => {
    jobs.set(canvas, { type: "reveal", t0: performance.now(), dur, img, a: hexRGB(palette[0]), done });
    kick();
  });
}
export function stop(canvas) { const j = jobs.get(canvas); jobs.delete(canvas); j?.done?.(); }

/** Companion orb; returns controls. */
export function orb(canvas, palette = ["#8E7CFF", "#FF9F7A"]) {
  if (!init()) return { think() {}, idle() {}, flash() {} };
  const job = { type: "orb", t0: performance.now(), energy: 0, target: 0, flash: 0, a: hexRGB(palette[0]), b: hexRGB(palette[1]) };
  jobs.set(canvas, job); kick();
  return {
    think() { job.target = 1; jobs.set(canvas, job); kick(); },
    idle() { job.target = 0; },
    flash() { job.flash = 1; },
  };
}
