// A small path tracer in a WebGL2 canvas: the "photo studio" of the pictures. One pixel = one unit on the plane z = 0, y goes up,
// the camera is an architect's (shifted) lens: verticals stay vertical and the type of the HTML layer can be placed in the same pixels.
// A scene gives: map(p) = distance to its solids (m = material), albedo(m,p,n), and flat cut-outs ("sprites") that cast real shadows.
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });

/** Exact euclidean distance (Felzenszwalb) of a w×h mask, in pixels. */
function edt(on, w, h) {
  const INF = 1e12, g = new Float64Array(w * h); for (let i = 0; i < g.length; i++) g[i] = on[i] ? 0 : INF;
  const line = (n, get, set) => { const f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1); for (let i = 0; i < n; i++) f[i] = get(i); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) { let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); while (s <= z[k]) { k--; s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); } k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) ** 2 + f[v[k]]); } };
  for (let x = 0; x < w; x++) line(h, (y) => g[y * w + x], (y, d) => { g[y * w + x] = d; });
  for (let y = 0; y < h; y++) line(w, (x) => g[y * w + x], (x, d) => { g[y * w + x] = d; });
  return g.map(Math.sqrt);
}
/** Signed distance of whatever is drawn (opaque) on a canvas. */
function sdf(cv) {
  const { width: w, height: h } = cv, a = cv.getContext("2d").getImageData(0, 0, w, h).data, on = new Uint8Array(w * h), off = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { on[i] = a[i * 4 + 3] > 127; off[i] = !on[i]; }
  const o = edt(on, w, h), n = edt(off, w, h), d = new Float32Array(w * h); for (let i = 0; i < d.length; i++) d[i] = o[i] - n[i] + (on[i] ? .5 : -.5);
  // two passes of a 3×3 mean take the pixel steps out of the slanted edges
  let e = d; for (let k = 0; k < 2; k++) { const g = Float32Array.from(e); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += e[(y + j) * w + x + i]; g[y * w + x] = s / 9; } e = g; }
  return { sdf: e, w, h };
}
const canvas = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); return c; };

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform int uPass; uniform vec2 uRes; uniform vec3 uEye; uniform sampler2D uPrev; out vec4 o;
uint sd; float rnd(){ sd = sd*747796405u+2891336453u; uint w=((sd>>((sd>>28u)+4u))^sd)*277803737u; w=(w>>22u)^w; return float(w)*2.3283064365e-10; }
float box3(vec3 p, vec3 b, float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float box2(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float extrude(float d, float z, float h, float r){ vec2 w=vec2(d+r, abs(z)-h+r); return min(max(w.x,w.y),0.)+length(max(w,0.))-r; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 hex(int h){ return lin(vec3(float((h>>16)&255),float((h>>8)&255),float(h&255))/255.); }
/** distance to a drawn shape whose canvas has its top-left corner at (x, yTop) */
float shape(sampler2D t, vec2 p, vec2 tl){ vec2 s=vec2(textureSize(t,0)); vec2 q=vec2(p.x-tl.x, tl.y-p.y); vec2 c=clamp(q, vec2(1.), s-1.); return textureLod(t,c/s,0.).r*.96+length(q-c); }
`;
async function trace(S) {
  const cv = document.createElement("canvas"); cv.width = S.w; cv.height = S.h; const gl = cv.getContext("webgl2", { preserveDrawingBuffer: true });
  gl.getExtension("EXT_color_buffer_float"); gl.getExtension("OES_texture_float_linear");
  const sp = S.sprites || [], units = []; let decl = "";
  const tex = (img) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); const P = (k, v) => gl.texParameteri(gl.TEXTURE_2D, k, v);
    P(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_MIN_FILTER, gl.LINEAR); P(gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (img.sdf) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, img.w, img.h, 0, gl.RED, gl.FLOAT, img.sdf); else { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } return t; };
  for (const [k, v] of Object.entries(S.tex || {})) { decl += `uniform sampler2D ${k};\n`; units.push([k, tex(v)]); }
  for (let i = 0; i < sp.length; i++) { decl += `uniform sampler2D sp${i};\n`; units.push([`sp${i}`, tex(await load(sp[i].src))]); }
  const f = (n) => Number(n).toFixed(4), v3 = (a) => `vec3(${a.map(f)})`;
  // a cut-out: centre x,y, plane z, size w×h, turn r (degrees), depth it is taken to have when it casts a shadow
  const uv = (s, z) => `vec2 q=(ro+rd*t).xy-vec2(${f(s.x)},${f(s.y)}); q=rot(${f(-(s.r || 0) * Math.PI / 180)})*q; q=vec2(.5+q.x/${f(s.w)},.5-q.y/${f(s.h)});`;
  const see = sp.map((s, i) => `t=(${f(s.z)}-ro.z)/rd.z; if(t>.5&&t<best){ ${uv(s)} if(all(greaterThan(q,vec2(0)))&&all(lessThan(q,vec2(1)))){ vec4 c=textureLod(sp${i},q,0.); if(rnd()<c.a){ best=t; id=${i}; col=lin(clamp(c.rgb/max(c.a,.01),0.,1.))*${v3(s.tint || [1, 1, 1])}; } } }`).join("\n");
  const cast = sp.map((s, i) => { const n = s.slices || 4; return `if(skip!=${i}) for(int k=0;k<${n};k++){ t=(${f(s.z)}-${f(s.depth || 0)}*float(k)/${f(Math.max(1, n - 1))}-ro.z)/rd.z; if(t>.5&&t<tmax){ ${uv(s)} if(all(greaterThan(q,vec2(0)))&&all(lessThan(q,vec2(1)))) if(rnd()<textureLod(sp${i},q,0.).a) return 0.; } }`; }).join("\n");
  const amb = sp.map((s, i) => `if(id==${i}) return ${v3(s.amb || [.5, .5, .5])};`).join(" "), dir = sp.map((s, i) => `if(id==${i}) return ${f(s.sun ?? .6)};`).join(" ");
  const frag = COMMON + decl + S.glsl + `
vec3 spAmb(int id){ ${amb} return vec3(.5); } float spSun(int id){ ${dir} return .6; }
vec3 nrm(vec3 p){ int m; vec2 e=vec2(.35,-.35); return normalize(e.xyy*map(p+e.xyy,m)+e.yyx*map(p+e.yyx,m)+e.yxy*map(p+e.yxy,m)+e.xxx*map(p+e.xxx,m)); }
float march(vec3 ro, vec3 rd, float tmax, out int m){ float t=0.; for(int i=0;i<${S.steps || 110};i++){ float d=map(ro+rd*t,m); if(d<.25) return t; t+=d; if(t>tmax) break; } return -1.; }
int sprite(vec3 ro, vec3 rd, inout float best, out vec3 col){ int id=-1; float t; col=vec3(0); ${see} return id; }
float vis(vec3 ro, vec3 rd, float tmax, int skip){ float t; ${cast} int m; t=0.; for(int i=0;i<70;i++){ float d=${S.shade ? 'shade' : 'map'}(ro+rd*t,m); if(d<.2) return 0.; t+=max(d,.5); if(t>tmax) return 1.; } return 1.; }
vec3 cosw(vec3 n){ float a=6.2831853*rnd(), z=2.*rnd()-1., r=sqrt(max(0.,1.-z*z)); return normalize(n+vec3(r*cos(a),r*sin(a),z)*.999); }
vec3 sunDir(){ vec3 d=normalize(${v3(S.sun.dir)}); return normalize(d+${f(S.sun.cone || .02)}*(vec3(rnd(),rnd(),rnd())*2.-1.)); }
vec3 direct(vec3 p, vec3 n, int skip){ vec3 L=vec3(0); vec3 s=sunDir(); float c=dot(n,s); float g=c>0.?${S.gobo ? 'gobo(p,s)' : '1.'}:0.; if(g>0.) L+=${v3(S.sun.col)}*g*c*vis(p,s,4000.,skip);
${S.lamp ? `vec3 lp=${v3(S.lamp.p)}+vec3((rnd()*2.-1.)*${f(S.lamp.sx)},0.,(rnd()*2.-1.)*${f(S.lamp.sz)}); vec3 l=lp-p; float d2=dot(l,l),d=sqrt(d2); l/=d; float cc=dot(n,l), cl=l.y; if(cc>0.&&cl>0.) L+=${v3(S.lamp.col)}*cc*cl*${f(S.lamp.k)}/d2*vis(p,l,d-4.,skip);` : ""} return L; }
void main(){ sd=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(uPass)*26699u; for(int i=0;i<3;i++) rnd();
 vec3 sum=vec3(0); vec2 j=vec2(rnd()+rnd(),rnd()+rnd())*.75-.25; vec3 ro=uEye, rd=normalize(vec3(gl_FragCoord.xy-.5+j,0.)-uEye), T=vec3(1);
 float t0=(uEye.z-${f(S.near || 900)})/-rd.z; ro+=rd*t0;
 for(int b=0;b<${S.bounces || 3};b++){ int m; float t=march(ro,rd,9000.,m); float best=t<0.?1e9:t; vec3 col; int id=sprite(ro,rd,best,col);
  if(id>=0){ vec3 p=ro+rd*best; sum+=T*col*(spAmb(id)+spSun(id)*direct(p+vec3(0,0,1.),normalize(vec3(0.,.35,1.)),id)); break; }
  if(t<0.){ sum+=T*sky(rd); break; }
  vec3 p=ro+rd*t, n=nrm(p); vec3 a=albedo(m,p,n); ${S.sign ? `if(m==${S.sign}){ sum+=T*(b==0?vec3(1.02,1.03,1.06):vec3(2.6,2.7,3.0)); break; }` : ''} p+=n*.8;
  float F=gloss(m); F=F+(1.-F)*pow(1.-max(dot(n,-rd),0.),5.)*step(.001,F)*.6;
  if(rnd()<F){ rd=normalize(reflect(rd,n)+rough(m)*(vec3(rnd(),rnd(),rnd())*2.-1.)); ro=p; continue; }
  T*=a; sum+=T*min(direct(p,n,-1),vec3(${f(S.clamp || 6)})); ro=p; rd=cosw(n); }
 vec4 pr=texelFetch(uPrev,ivec2(gl_FragCoord.xy),0); o=vec4(pr.rgb+min(sum,vec3(8.)),1.); }`;
  const show = `#version 300 es
precision highp float; uniform sampler2D uPrev; uniform float uN; out vec4 o; void main(){ vec3 c=texelFetch(uPrev,ivec2(gl_FragCoord.xy),0).rgb/uN*${f(S.exposure || 1)};
 vec3 s=.78+.22*(1.-exp(-(c-.78)/.22)); c=mix(c,s,step(.78,c)); o=vec4(pow(c,vec3(1./2.2)),1.); }`;
  const prog = (fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, `#version 300 es\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }`], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h) + "\n" + s.split("\n").map((l, i) => i + 1 + " " + l.slice(0, 200)).join("\n").slice(0, 200)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const P = prog(frag), Q = prog(show), U = (p, n) => gl.getUniformLocation(p, n);
  const buf = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, S.w, S.h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return [t, fb]; });
  gl.viewport(0, 0, S.w, S.h); gl.useProgram(P); units.forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U(P, n), i + 1); });
  gl.uniform1i(U(P, "uPrev"), 0); gl.uniform2f(U(P, "uRes"), S.w, S.h); gl.uniform3f(U(P, "uEye"), ...S.eye); const px = new Float32Array(4); const t0 = performance.now();
  for (let i = 0; i < S.spp; i++) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, buf[i % 2][0]); gl.bindFramebuffer(gl.FRAMEBUFFER, buf[1 - (i % 2)][1]); gl.uniform1i(U(P, "uPass"), i); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px); if (i === 3) console.log("ms/pass", ((performance.now() - t0) / 4) | 0); await new Promise((r) => setTimeout(r)); }
  gl.useProgram(Q); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, buf[S.spp % 2][0]); gl.uniform1i(U(Q, "uPrev"), 0); gl.uniform1f(U(Q, "uN"), S.spp); gl.drawArrays(gl.TRIANGLES, 0, 3);
  return cv;
}
