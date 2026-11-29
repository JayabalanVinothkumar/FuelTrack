// Minimal WebGL helpers shared by every shader effect.
export const QUAD_VS = `attribute vec2 p; varying vec2 uv; void main(){ uv = p*0.5+0.5; gl_Position = vec4(p,0.,1.); }`;

// Shared GLSL snippets: hash/noise used by several effects.
export const NOISE = `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.03; a*=.5; } return v; }
`;

export function context(canvas, opts = {}) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false, ...opts });
  if (!gl) return null;
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  return gl;
}

export function program(gl, fs, vs = QUAD_VS) {
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + "\n" + src);
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, "precision highp float;\n" + fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const loc = gl.getAttribLocation(p, "p");
  const uni = {};
  return {
    use() {
      gl.useProgram(p);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      return this;
    },
    set(name, ...v) {
      const u = uni[name] ?? (uni[name] = gl.getUniformLocation(p, name));
      if (u == null) return this;
      if (v.length === 1 && typeof v[0] === "number") gl.uniform1f(u, v[0]);
      else if (v.length === 2) gl.uniform2f(u, ...v);
      else if (v.length === 3) gl.uniform3f(u, ...v);
      else if (v.length === 4) gl.uniform4f(u, ...v);
      return this;
    },
    seti(name, v) { const u = uni[name] ?? (uni[name] = gl.getUniformLocation(p, name)); gl.uniform1i(u, v); return this; },
    draw() { gl.drawArrays(gl.TRIANGLES, 0, 6); return this; },
  };
}

export function hexRGB(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
