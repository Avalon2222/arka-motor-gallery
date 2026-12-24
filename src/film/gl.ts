/**
 * Penggambar kanvas film: menumpuk lapisan foto, lalu mengecat ulang badan mobil
 * langsung di shader dari satu foto dan satu peta cat.
 *
 * Model catnya: piksel = s × A + sisa, dengan A warna cat asli (merah) dan "sisa"
 * berisi pantulan, kaca, dan bayangan. Warna baru cukup mengganti A.
 */
import type { Layer } from "./timeline.ts";

const VERT = `
attribute vec2 aPos;
uniform vec4 uRect;   // x, y, w, h dalam 0..1 layar, y ke bawah
uniform vec4 uUv;     // u0, v0, u1, v1
varying vec2 vUv;
varying vec2 vStage;
void main() {
  vec2 stage = uRect.xy + aPos * uRect.zw;
  vStage = stage;
  vUv = mix(uUv.xy, uUv.zw, aPos);
  gl_Position = vec4(stage.x * 2.0 - 1.0, 1.0 - stage.y * 2.0, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec2 vUv;
varying vec2 vStage;
uniform sampler2D uImg;
uniform sampler2D uMap;
uniform sampler2D uDep;
uniform float uHasMap;
uniform vec2 uPar;
uniform float uAlpha;
uniform float uShade;
uniform vec4 uWipe;   // kemajuan, x0, x1, kemiringan
uniform vec4 uSweep;  // sama, untuk sapuan warna cat
uniform vec4 uPA;     // rgb = k × warna tujuan (linear), a = 1 bila warna asli
uniform vec4 uPB;
uniform vec3 uQA;     // lift, neutral, gloss
uniform vec3 uQB;
uniform float uSrc;

vec3 toLin(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 repaint(vec3 lin, float s, vec4 P, vec3 Q) {
  vec3 src = vec3(1.0, uSrc, uSrc) / (1.0 - uSrc);
  vec3 rest = max(lin - s * src, 0.0);
  float m = smoothstep(0.004, 0.05, s);
  float l = dot(rest, vec3(0.2126, 0.7152, 0.0722));
  rest = mix(rest, vec3(l), Q.y * m);
  rest *= 1.0 + (Q.z - 1.0) * m;
  float f = s * (1.0 + Q.x * (1.0 - s) * (1.0 - s));
  return mix(rest + f * P.rgb, lin, P.a);
}
void main() {
  vec2 uv = vUv;
  float d = texture2D(uDep, uv).r;
  uv += (d - 0.42) * uPar;
  vec3 c = texture2D(uImg, uv).rgb;
  if (uHasMap > 0.5) {
    float q = texture2D(uMap, uv).r;
    float s = q * q;
    vec3 lin = toLin(c);
    vec3 col = repaint(lin, s, uPA, uQA);
    if (uSweep.x < 1.0) {
      float coord = vStage.x + uSweep.w * (vStage.y - 0.5);
      float edge = mix(uSweep.y - 0.1, uSweep.z + 0.1, uSweep.x);
      float done = 1.0 - smoothstep(edge - 0.045, edge + 0.045, coord);
      col = mix(col, repaint(lin, s, uPB, uQB), done);
      float g = exp(-pow((coord - edge) / 0.035, 2.0)) * smoothstep(0.004, 0.06, s);
      col += g * 0.3 * vec3(1.0, 0.95, 0.86);
    }
    c = toSrgb(col);
  }
  float alpha = uAlpha;
  if (uWipe.x < 1.0) {
    float coord = vStage.x + uWipe.w * (vStage.y - 0.5);
    float edge = mix(uWipe.y - 0.14, uWipe.z + 0.14, uWipe.x);
    alpha *= 1.0 - smoothstep(edge - 0.03, edge + 0.03, coord);
    float g = exp(-pow((coord - edge + 0.03) / 0.03, 2.0));
    c += g * 0.22 * vec3(1.0, 0.94, 0.84);
  }
  c *= 1.0 - uShade;
  gl_FragColor = vec4(c, alpha);
}`;

export interface PaintSpec {
  /** rgb linear tujuan dikali k; null untuk warna asli. */
  rgb: [number, number, number] | null;
  lift: number;
  neutral: number;
  gloss: number;
}

export interface PaintState {
  from: PaintSpec;
  to: PaintSpec;
  /** 0..1, 1 berarti sudah selesai. */
  t: number;
  /** Nilai a (kadar hijau dan biru pada cat asli). */
  src: number;
}

export interface TexInfo {
  img: string;
  map?: string;
  dep?: string;
}

interface Tex {
  img: WebGLTexture | null;
  map: WebGLTexture | null;
  dep: WebGLTexture | null;
  state: "idle" | "loading" | "ready" | "error";
}

const IDENT: PaintSpec = { rgb: null, lift: 0, neutral: 0, gloss: 1 };

export function srgbToLinear(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return [ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255)];
}

export class Painter {
  private gl: WebGLRenderingContext;
  private prog: WebGLProgram;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private tex = new Map<string, Tex>();
  private blank: WebGLTexture;
  private grey: WebGLTexture;
  lost = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private sources: (key: string) => TexInfo,
    private onReady: (key: string) => void,
  ) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL tidak tersedia");
    this.gl = gl;
    const vs = this.shader(gl.VERTEX_SHADER, VERT);
    const fs = this.shader(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "Shader gagal");
    this.prog = prog;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    for (const name of ["uRect", "uUv", "uImg", "uMap", "uDep", "uHasMap", "uPar", "uAlpha", "uShade", "uWipe", "uSweep", "uPA", "uPB", "uQA", "uQB", "uSrc"]) {
      this.loc[name] = gl.getUniformLocation(prog, name);
    }
    gl.uniform1i(this.loc.uImg, 0);
    gl.uniform1i(this.loc.uMap, 1);
    gl.uniform1i(this.loc.uDep, 2);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.blank = this.solid(0);
    this.grey = this.solid(107);
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.lost = true;
    });
  }

  private shader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "Shader gagal");
    return sh;
  }

  private solid(value: number): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([value, value, value, 255]));
    return tex;
  }

  /** Peta cat dan peta kedalaman hanya satu kanal, jadi cukup disimpan sebagai luminans. */
  private upload(image: TexImageSource, grey = false, into: WebGLTexture | null = null): WebGLTexture {
    const gl = this.gl;
    const tex = into ?? gl.createTexture()!;
    const format = grey ? gl.LUMINANCE : gl.RGBA;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, format, gl.UNSIGNED_BYTE, image);
    if (into) return tex;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  isReady(key: string): boolean {
    return this.tex.get(key)?.state === "ready";
  }

  /** Mulai memuat tekstur sebuah adegan; aman dipanggil berulang. */
  ensure(key: string): Promise<void> {
    const have = this.tex.get(key);
    if (have && have.state !== "idle") return Promise.resolve();
    const entry: Tex = { img: null, map: null, dep: null, state: "loading" };
    this.tex.set(key, entry);
    const info = this.sources(key);
    const load = (url?: string) =>
      new Promise<HTMLImageElement | null>((done) => {
        if (!url) return done(null);
        const image = new Image();
        image.decoding = "async";
        image.onload = () => done(image);
        image.onerror = () => done(null);
        image.src = url;
      });
    return Promise.all([load(info.img), load(info.map), load(info.dep)]).then(([img, map, dep]) => {
      // kuncinya bisa sudah dilepas selagi gambarnya dimuat
      if (this.tex.get(key) !== entry) return;
      if (!img || this.lost) {
        entry.state = "error";
        return;
      }
      entry.img = this.upload(img);
      entry.map = map ? this.upload(map, true) : null;
      entry.dep = dep ? this.upload(dep, true) : null;
      entry.state = "ready";
      this.onReady(key);
    });
  }

  /**
   * Pasang atau ganti gambar sebuah kunci dari elemen yang sudah dimuat. Dipakai putaran mobil:
   * satu tekstur diisi ulang tiap kali sudut pandang berganti.
   */
  put(key: string, img: TexImageSource, map: TexImageSource | null): void {
    if (this.lost) return;
    let entry = this.tex.get(key);
    if (!entry) {
      entry = { img: null, map: null, dep: null, state: "ready" };
      this.tex.set(key, entry);
    }
    entry.img = this.upload(img, false, entry.img);
    if (map) entry.map = this.upload(map, true, entry.map);
    entry.state = "ready";
  }

  /** Lepas tekstur sebuah kunci supaya memori kartu grafis tidak menumpuk. */
  drop(key: string): void {
    const entry = this.tex.get(key);
    if (!entry) return;
    for (const tex of [entry.img, entry.map, entry.dep]) if (tex) this.gl.deleteTexture(tex);
    this.tex.delete(key);
  }

  resize(width: number, height: number): void {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.gl.viewport(0, 0, width, height);
  }

  /**
   * Gambar satu bingkai. Ukuran lapisan dalam piksel CSS; W dan H ukuran panggung.
   * Mengembalikan false bila ada lapisan yang teksturnya belum siap.
   */
  draw(
    layers: Layer[],
    W: number,
    H: number,
    dims: (tex: string) => { w: number; h: number },
    paint: (tex: string) => PaintState | null,
    par: [number, number],
  ): boolean {
    const gl = this.gl;
    const L = this.loc;
    gl.clearColor(0.047, 0.043, 0.039, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    let complete = true;
    for (const layer of layers) {
      const tex = this.tex.get(layer.tex);
      if (!tex || tex.state !== "ready" || !tex.img) {
        complete = false;
        continue;
      }
      if (layer.alpha <= 0.002) continue;
      const { rect, cam } = layer;
      const size = dims(layer.tex);
      const su = rect.w / (size.w * cam.scale);
      const sv = rect.h / (size.h * cam.scale);
      gl.uniform4f(L.uRect, rect.x / W, rect.y / H, rect.w / W, rect.h / H);
      gl.uniform4f(L.uUv, cam.cu - su / 2, cam.cv - sv / 2, cam.cu + su / 2, cam.cv + sv / 2);
      gl.uniform2f(L.uPar, par[0], par[1]);
      gl.uniform1f(L.uAlpha, layer.alpha);
      gl.uniform1f(L.uShade, layer.shade);
      gl.uniform4f(L.uWipe, layer.wipe === null ? 1 : layer.wipe, layer.span[0], layer.span[1], -0.22);
      const state = tex.map ? paint(layer.tex) : null;
      gl.uniform1f(L.uHasMap, state ? 1 : 0);
      if (state) {
        const set = (pLoc: WebGLUniformLocation | null, qLoc: WebGLUniformLocation | null, spec: PaintSpec) => {
          const rgb = spec.rgb ?? [0, 0, 0];
          gl.uniform4f(pLoc, rgb[0], rgb[1], rgb[2], spec.rgb ? 0 : 1);
          gl.uniform3f(qLoc, spec.lift, spec.neutral, spec.gloss);
        };
        set(L.uPA, L.uQA, state.t >= 1 ? state.to : state.from);
        set(L.uPB, L.uQB, state.to);
        gl.uniform4f(L.uSweep, state.t, layer.span[0], layer.span[1], -0.3);
        gl.uniform1f(L.uSrc, state.src);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex.img);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, tex.map ?? this.blank);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, tex.dep ?? this.grey);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    return complete;
  }

  /** release: kembalikan konteks ke browser; hanya untuk kanvas yang tidak dipakai lagi. */
  dispose(release = false): void {
    const gl = this.gl;
    for (const entry of this.tex.values()) {
      if (entry.img) gl.deleteTexture(entry.img);
      if (entry.map) gl.deleteTexture(entry.map);
      if (entry.dep) gl.deleteTexture(entry.dep);
    }
    this.tex.clear();
    if (release) {
      this.lost = true;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }
}

export const IDENTITY_PAINT = IDENT;
