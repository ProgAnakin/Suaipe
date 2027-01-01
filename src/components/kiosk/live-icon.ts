import { RIGS, type Pose, type Rig, type Root } from "./rigs";
import DATA from "./rig-data.json";

/**
 * Draws one topic object and bends it on its skeleton (rigs.ts). The parts are the still picture taken apart (rig-data.json, rig-<topic>.webp): at rest
 * they are the still again. Each part is a grid of points with their real depth, moved by up to four bones in the vertex shader.
 * One WebGL context for the whole kiosk, on one canvas that goes from card to card.
 */
const CELLS = 28; // the grid over the still (docs/design/vitrine/3d/export_rigs.py: 560 px in cells of 20)
const STILL = 560;
/** the same shadow as `.k-shade` in quiz.css, in CSS pixels */
const SHADOW = { x: 26, y: 34, blur: 26, color: [28 / 255, 62 / 255, 170 / 255, 0.24] };
const MOST_PIXELS = 1.6e6;
const BONES = 16;

const SKIN = `attribute vec3 p;attribute vec2 uv;attribute vec4 bone,weight;uniform vec4 m[${BONES * 3}],place;varying vec2 at;
vec3 by(float b){int i=int(b)*3;vec4 q=vec4(p,1.);return vec3(dot(m[i],q),dot(m[i+1],q),dot(m[i+2],q));}
void main(){vec3 q=by(bone.x)*weight.x+by(bone.y)*weight.y+by(bone.z)*weight.z+by(bone.w)*weight.w;at=uv;gl_Position=vec4(place.xy+q.xy*place.zw,0.,1.);}`;
const PAINT = `precision mediump float;uniform sampler2D art;varying vec2 at;void main(){gl_FragColor=texture2D(art,at);}`;
const SHEET = `attribute vec2 p;uniform vec2 shift;varying vec2 at;void main(){at=p-shift;gl_Position=vec4(p*2.-1.,0.,1.);}`;
/** a gaussian along `step` of what stands out, on the small maps only */
const BLUR = `precision mediump float;uniform sampler2D art;uniform vec2 step;varying vec2 at;
void main(){float a=0.,n=0.;for(int i=-9;i<=9;i++){float k=float(i),w=exp(-k*k/32.);a+=w*texture2D(art,at+k*step).a;n+=w;}gl_FragColor=vec4(a/n);}`;
/** the finished shadow in its colour, on the whole canvas: one reading a point */
const TINT = `precision mediump float;uniform sampler2D art;uniform vec4 color;varying vec2 at;
void main(){bool beside=any(greaterThan(abs(at-.5),vec2(.5)));gl_FragColor=beside?vec4(0.):color*texture2D(art,at).a;}`;
const MAP = SHADOW.blur / 4; // CSS pixels per pixel of the shadow: the gaussian above has a deviation of 4

/** 3×4, row by row */
type M = number[];
const mul = (a: M, b: M): M => Array.from({ length: 12 }, (_, i) => {
  const r = i - (i % 4), c = i % 4;
  return a[r] * b[c] + a[r + 1] * b[c + 4] + a[r + 2] * b[c + 8] + (c === 3 ? a[r + 3] : 0);
});
/** turned, scaled and moved about a point */
const about = (at: number[], { move, turn, size }: Pose): M => {
  const angle = Math.hypot(...turn), [x, y, z] = angle ? turn.map((v) => v / angle) : turn, s = Math.sin(angle), c = Math.cos(angle), k = 1 - c;
  const r = [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
  const row = (i: number) => { const [a, b, d] = [r[i * 3] * size[0], r[i * 3 + 1] * size[1], r[i * 3 + 2] * size[2]]; return [a, b, d, at[i] + move[i] - a * at[0] - b * at[1] - d * at[2]]; };
  return [...row(0), ...row(1), ...row(2)];
};
const rest = (): Pose => ({ move: [0, 0, 0], turn: [0, 0, 0], size: [1, 1, 1] });

interface Spring { x: number; v: number; a: number; to: number }
const spring = (): Spring => ({ x: 0, v: 0, a: 0, to: 0 });

/** A rig in time. No picture in here: it can be tested and filmed as it is. */
export class Motion {
  private springs = new Map<string, Spring>();
  private card = spring();
  private at: number;
  /** `wait` = seconds of rest before the first beat */
  constructor(private rig: Rig, private view: M, wait = 0.2) {
    this.at = -wait;
    for (const name of Object.keys(rig.springs)) this.springs.set(name, spring());
  }

  /** `card` = how far the card is pushed aside, 1 = half the object */
  step(seconds: number, card = 0) {
    const n = Math.ceil(seconds / 0.005), h = seconds / n;
    this.card.to = card;
    for (let i = 0; i < n; i++) {
      const before = this.at;
      this.at += h;
      for (const [when, name, to] of this.rig.beat) if (when > before - 1e-9 && when <= this.at - 1e-9) this.springs.get(name)!.to = to;
      if (this.at >= this.rig.every) this.at -= this.rig.every;
      this.move(this.card, 7, 1, 0, h);
      for (const [name, s] of this.springs) {
        let force = 0;
        for (const [other, k] of Object.entries(this.rig.follow?.[name] ?? {})) force += k! * (other === "card" ? this.card : this.springs.get(other)!).a;
        this.move(s, ...this.rig.springs[name], force, h);
      }
    }
  }

  private move(s: Spring, hz: number, damping: number, force: number, h: number) {
    const w = 2 * Math.PI * hz;
    s.a = w * w * (s.to - s.x) - 2 * damping * w * s.v + force;
    s.v += s.a * h;
    s.x += s.v * h;
  }

  /** the matrices of the bones, from the model to the picture */
  bones(): M[] {
    const root: Root = { x: 0, y: 0, lean: 0, nod: 0, squash: 0 }, poses = this.rig.bones.map(rest), out: M[] = [];
    this.rig.pose(Object.fromEntries([...this.springs].map(([name, s]) => [name, name === "sway" ? Math.max(-0.3, Math.min(0.3, s.x)) : s.x])), poses, root);
    const thin = 1 / Math.sqrt(1 + root.squash);
    const top = mul(about([...this.rig.foot, 0], { move: [root.x, root.y, 0], turn: [root.nod, 0, root.lean], size: [thin, 1 + root.squash, thin] }), this.view);
    this.rig.bones.forEach(({ at, under }, i) => { const own = about(at, poses[i]); out.push(under === undefined ? own : mul(out[under], own)); });
    return out.map((m) => mul(top, m));
  }
}

/** Has anything gone further than half a point of the screen? (1 = half the object, about 350 CSS pixels) */
export const moved = (now: number[], then: number[]) => now.some((v, i) => Math.abs(v - then[i]) > 0.0008);

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
type Data = { size: number[]; view: M; layers: { at: number[]; tile: number[]; on: string; z: string }[] };
const dataOf = (tag: string) => (DATA as Record<string, Data>)[tag];

/** The points of all parts (x y z of the model, u v, four bones, four weights) and their triangles, back to front. */
export function build(rig: Rig, data: Data) {
  const points: number[] = [], triangles: number[] = [], v = data.view, k = 1 / (v[0] ** 2 + v[4] ** 2 + v[8] ** 2);
  data.layers.forEach(({ at: [c0, r0, cols, rows], tile, on, z }, layer) => {
    const { bones, soft = 1 } = rig.skins[layer], first = points.length / 13;
    for (let r = 0, i = 0; r <= rows; r++) for (let c = 0; c <= cols; c++, i += 2) {
      const x = (c0 + c) / CELLS, y = (r0 + r) / CELLS;
      const s = [x * 2 - 1 - v[3], 1 - y * 2 - v[7], (B64.indexOf(z[i]) * 64 + B64.indexOf(z[i + 1])) / 1024 - 2 - v[11]];
      const p = [0, 1, 2].map((j) => k * (v[j] * s[0] + v[j + 4] * s[1] + v[j + 8] * s[2])); // the view is a turn and a scale: its transpose is its inverse
      const far = bones.map((b) => rig.bones[b].at.reduce((sum, a, j) => sum + (a - p[j]) ** 2, 0)), near = Math.min(...far);
      const all = bones.map((b, j) => ({ b, w: Math.exp((near - far[j]) / (2 * soft * soft)) })).sort((a, b) => b.w - a.w), fifth = all[4]?.w ?? 0;
      const pull = all.slice(0, 4).map(({ b, w }) => ({ b, w: w - fifth })), sum = pull.reduce((a, q) => a + q.w, 0); // less the fifth: no kink where another bone becomes one of the four
      points.push(...p, (x * STILL + tile[0]) / data.size[0], (y * STILL + tile[1]) / data.size[1], ...[0, 1, 2, 3].map((j) => pull[j]?.b ?? 0), ...[0, 1, 2, 3].map((j) => (pull[j]?.w ?? 0) / sum));
      const cell = r * cols + c;
      if (r < rows && c < cols && B64.indexOf(on[Math.floor(cell / 6)]) >> (5 - cell % 6) & 1) { const a = first + r * (cols + 1) + c, b = a + cols + 1; triangles.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  });
  return { points: new Float32Array(points), triangles: new Uint16Array(triangles) };
}

/** Where the still picture lies in the canvas, in CSS pixels, and the size of the canvas. */
export interface Place { x: number; y: number; size: number; width: number; height: number }

export class Stage {
  readonly canvas = document.createElement("canvas");
  private gl: WebGLRenderingContext;
  private skin; private blur; private tint; private maps; private sheet; private points; private triangles; private art;
  private count = 0;
  private motion?: Motion;
  private place?: Place;
  private small = [1, 1];
  private shown?: number[];

  /** Throws where WebGL is missing. */
  constructor() {
    const gl = this.canvas.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
    if (!gl) throw new Error("no WebGL");
    this.gl = gl;
    this.skin = this.program(SKIN, PAINT, ["p", "uv", "bone", "weight"]);
    this.blur = this.program(SHEET, BLUR, ["p"]);
    this.tint = this.program(SHEET, TINT, ["p"]);
    this.sheet = gl.createBuffer(); this.points = gl.createBuffer(); this.triangles = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sheet); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.art = this.texture();
    this.maps = [0, 1].map(() => ({ art: this.texture(), frame: gl.createFramebuffer() }));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  private program(vertex: string, fragment: string, names: string[]) {
    const gl = this.gl, program = gl.createProgram()!;
    [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([type, source]) => { const s = gl.createShader(type as number)!; gl.shaderSource(s, source as string); gl.compileShader(s); gl.attachShader(program, s); });
    names.forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("the icon's shader does not link");
    const places = new Map<string, WebGLUniformLocation | null>(); // asked once: in Safari the question waits for the process that draws
    return { program, at: (name: string) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name)); return places.get(name)!; } };
  }

  private texture() {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  load(tag: string, art: TexImageSource, wait?: number) {
    const gl = this.gl, rig = RIGS.get(tag)!, data = dataOf(tag)!, { points, triangles } = build(rig, data);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.points); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.triangles); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, this.art); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
    this.count = triangles.length;
    this.motion = new Motion(rig, data.view, wait);
  }

  lay(place: Place) {
    const gl = this.gl, { width, height } = place, density = Math.min(window.devicePixelRatio || 1, Math.sqrt(MOST_PIXELS / (width * height)));
    this.place = place; this.small = [Math.ceil(width / MAP), Math.ceil(height / MAP)];
    this.canvas.width = Math.round(width * density); this.canvas.height = Math.round(height * density);
    for (const { art, frame } of this.maps) {
      gl.bindTexture(gl.TEXTURE_2D, art); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.small[0], this.small[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, art, 0);
    }
  }

  /** `card` = how far the card is pushed aside, in CSS pixels */
  step(seconds: number, card = 0) { this.motion?.step(seconds, card / ((this.place?.size ?? STILL) / 2)); }

  /** False when nothing moved since the last picture: it costs the device nothing. `again` = the canvas is empty, draw anyway. */
  draw(again = false) {
    const { gl, place, motion, small: [w, h] } = this;
    if (!place || !motion) return false;
    const bones = motion.bones().flat();
    if (!again && this.shown && !moved(bones, this.shown)) return false;
    this.shown = bones;
    const px = [1 / place.width, 1 / place.height], half = place.size / 2;
    gl.useProgram(this.skin.program);
    gl.uniform4fv(this.skin.at("m"), bones);
    gl.uniform4f(this.skin.at("place"), 2 * (place.x + half) * px[0] - 1, 1 - 2 * (place.y + half) * px[1], place.size * px[0], place.size * px[1]);
    // the object, small, twice blurred = its shadow; then the shadow and the object on it
    this.object(this.maps[0].frame, w, h);
    this.shade(this.maps[1].frame, w, h, this.maps[0].art, [1 / w, 0]);
    this.shade(this.maps[0].frame, w, h, this.maps[1].art, [0, 1 / h]);
    this.target(null, this.canvas.width, this.canvas.height);
    const [r, g, b, a] = SHADOW.color;
    gl.useProgram(this.tint.program); gl.uniform4f(this.tint.at("color"), r * a, g * a, b * a, a); gl.uniform2f(this.tint.at("shift"), SHADOW.x * px[0], -SHADOW.y * px[1]);
    this.cover(this.maps[0].art);
    gl.useProgram(this.skin.program); this.object(null, this.canvas.width, this.canvas.height, false);
    return true;
  }

  private target(frame: WebGLFramebuffer | null, w: number, h: number, clear = true) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, w, h);
    if (clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  }

  private object(frame: WebGLFramebuffer | null, w: number, h: number, clear = true) {
    const gl = this.gl;
    this.target(frame, w, h, clear);
    gl.bindTexture(gl.TEXTURE_2D, this.art); gl.bindBuffer(gl.ARRAY_BUFFER, this.points); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.triangles);
    [[3, 0], [2, 3], [4, 5], [4, 9]].forEach(([n, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, from * 4); });
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  }

  private shade(frame: WebGLFramebuffer, w: number, h: number, from: WebGLTexture, step: number[]) {
    const gl = this.gl;
    this.target(frame, w, h);
    gl.useProgram(this.blur.program); gl.uniform2fv(this.blur.at("step"), step);
    this.cover(from);
  }

  private cover(from: WebGLTexture) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, from); gl.bindBuffer(gl.ARRAY_BUFFER, this.sheet);
    [1, 2, 3].forEach((i) => gl.disableVertexAttribArray(i)); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
