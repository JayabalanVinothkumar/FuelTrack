// Liquid-glass "lens" shockwave drawn over the UI during view transitions.
// A thin refractive ring expands from the gesture point with a specular edge and faint chromatic fringe.
import { context, program } from "./gl.js";

const FS = `
varying vec2 uv; uniform vec2 res, c; uniform float t;
void main(){
  vec2 p = uv*res, cc = c*res;
  float d = length(p-cc);
  float R = t * length(res) * .75;
  float w = 38. + 60.*t;
  float x = (d-R)/w;
  float ring = exp(-x*x*2.2) * (1.-t);
  float spec = exp(-pow((d-R+w*.35)/(w*.18),2.)) * (1.-t);
  vec3 fringe = vec3(exp(-pow(x-.25,2.)*6.), exp(-x*x*6.), exp(-pow(x+.25,2.)*6.)) * .22 * (1.-t);
  vec3 col = vec3(1.)*spec*.55 + fringe;
  float a = ring*.10 + spec*.35 + max(max(fringe.r,fringe.g),fringe.b)*.5;
  gl_FragColor = vec4(col*a*2., a);
}`;

export function createLens(canvas) {
  const gl = context(canvas);
  if (!gl) return { pulse() {} };
  const prog = program(gl, FS).use();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let start = 0, cx = 0.5, cy = 0.5, raf = 0;
  const dpr = Math.min(2, devicePixelRatio || 1);
  function frame(now) {
    const t = (now - start) / 750;
    if (t >= 1) { gl.clear(gl.COLOR_BUFFER_BIT); canvas.style.opacity = 0; raf = 0; return; }
    prog.set("res", canvas.width, canvas.height).set("c", cx, 1 - cy).set("t", t).draw();
    raf = requestAnimationFrame(frame);
  }
  return {
    pulse(x = innerWidth / 2, y = innerHeight / 2) {
      canvas.width = Math.round(innerWidth * dpr * 0.5); canvas.height = Math.round(innerHeight * dpr * 0.5);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      cx = x / innerWidth; cy = y / innerHeight; start = performance.now(); canvas.style.opacity = 1;
      if (!raf) raf = requestAnimationFrame(frame);
    },
  };
}
