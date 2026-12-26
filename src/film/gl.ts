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

const COMMON = `
precision highp float;
varying vec2 vUv;
varying vec2 vStage;
uniform sampler2D uImg;
uniform sampler2D uMap;
uniform float uHasMap;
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
void finish(vec3 c, float q, float alpha) {
  if (uHasMap > 0.5) {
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
  alpha *= uAlpha;
  if (uWipe.x < 1.0) {
    float coord = vStage.x + uWipe.w * (vStage.y - 0.5);
    float edge = mix(uWipe.y - 0.14, uWipe.z + 0.14, uWipe.x);
    alpha *= 1.0 - smoothstep(edge - 0.03, edge + 0.03, coord);
    float g = exp(-pow((coord - edge + 0.03) / 0.03, 2.0));
    c += g * 0.22 * vec3(1.0, 0.94, 0.84);
  }
  c *= 1.0 - uShade;
  gl_FragColor = vec4(c, alpha);
}
`;

/** Di luar tepi foto, gambarnya dicerminkan: dipakai film saat kamera bergeser atau mundur melewati tepinya. */
const MIRROR = `float mirror(float x) { return 1.0 - abs(1.0 - abs(x)); }`;

/** Foto diam, dengan paralaks kecil dari peta kedalaman. */
const FRAG_PHOTO = `${COMMON}
uniform sampler2D uDep;
uniform vec2 uPar;
${MIRROR}
void main() {
  vec2 uv = vec2(mirror(vUv.x), vUv.y);
  uv += (texture2D(uDep, uv).r - 0.42) * uPar;
  finish(texture2D(uImg, uv).rgb, texture2D(uMap, uv).r, 1.0);
}`;

/**
 * Putaran mobil: sudut di antara dua bingkai. Medan gerak menggeser tiap titik kedua bingkai ke
 * tempatnya pada sudut itu, baru keduanya dibaurkan, jadi mobilnya benar-benar bergerak dan tidak
 * berbayang seperti larutan biasa.
 */
const FRAG_SPIN = `${COMMON}
uniform sampler2D uImgB;
uniform sampler2D uMapB;
uniform sampler2D uField;
uniform vec4 uCell;   // letak satu medan di lembarnya: x, y, w, h
uniform vec2 uGain;
uniform vec2 uHalf;   // setengah piksel medan, supaya tidak menyentuh medan tetangga
uniform float uT;
uniform vec2 uFeather; // lebar tepi atas dan bawah yang memudar; atas negatif berarti dicerminkan
${MIRROR}
vec2 motion(vec2 uv) {
  vec2 p = uCell.xy + clamp(uv, uHalf, 1.0 - uHalf) * uCell.zw;
  return (texture2D(uField, p).rg * 255.0 - 128.0) / 127.0 * uGain;
}
void main() {
  vec2 uv = vec2(mirror(vUv.x), uFeather.x < 0.0 ? mirror(vUv.y) : vUv.y);
  vec2 m = motion(uv);
  m = motion(uv - (uT - 0.5) * m);
  vec2 a = uv - uT * m;
  vec2 b = uv + (1.0 - uT) * m;
  float w = smoothstep(0.15, 0.85, uT);
  float edge = 1.0;
  if (uFeather.x > 0.0) edge *= smoothstep(0.0, uFeather.x, vUv.y);
  if (uFeather.y > 0.0) edge *= smoothstep(0.0, uFeather.y, 1.0 - vUv.y);
  edge *= step(min(0.0, uFeather.x), vUv.y) * step(vUv.y, 1.0);
  finish(mix(texture2D(uImg, a).rgb, texture2D(uImgB, b).rgb, w), mix(texture2D(uMap, a).r, texture2D(uMapB, b).r, w), edge);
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

/** Satu bingkai putaran di kartu grafis: fotonya dan peta catnya. */
export interface SpinTex {
  img: WebGLTexture;
  map: WebGLTexture;
}

/** Sudut yang sedang digambar: di antara bingkai a dan b, sejauh t. */
export interface SpinDraw {
  a: SpinTex;
  b: SpinTex | null;
  t: number;
  field: WebGLTexture | null;
  cell: [number, number, number, number];
  gain: [number, number];
  half: [number, number];
}

interface Program {
  prog: WebGLProgram;
  loc: Record<string, WebGLUniformLocation | null>;
}

const UNITS: Record<string, number> = { uImg: 0, uMap: 1, uDep: 2, uImgB: 2, uMapB: 3, uField: 4 };

const IDENT: PaintSpec = { rgb: null, lift: 0, neutral: 0, gloss: 1 };

export function srgbToLinear(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return [ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255)];
}

/**
 * Buka berkas gambar di luar utas utama. Elemen <img> baru didekode saat diunggah ke kartu grafis,
 * dan itu menahan gerak layar sampai seratus milidetik lebih untuk foto besar.
 */
export async function openBlob(blob: Blob, options?: ImageBitmapOptions): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    return options ? createImageBitmap(blob, options).catch(() => createImageBitmap(blob)) : createImageBitmap(blob);
  }
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
  } finally {
    URL.revokeObjectURL(image.src);
  }
  return image;
}

/** Unduh dan buka satu gambar; gangguan sesaat di server dicoba sekali lagi. */
async function openImage(url: string): Promise<ImageBitmap | HTMLImageElement> {
  let res = await fetch(url).catch(() => null);
  if (!res?.ok) {
    await new Promise((done) => setTimeout(done, 700));
    res = await fetch(url);
  }
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return openBlob(await res.blob());
}

export function closeImage(image: ImageBitmap | HTMLImageElement): void {
  if ("close" in image) image.close();
}

export class Painter {
  private gl: WebGLRenderingContext;
  private photo: Program;
  private turn: Program;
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
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.photo = this.program(FRAG_PHOTO);
    this.turn = this.program(FRAG_SPIN);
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

  private program(frag: string): Program {
    const gl = this.gl;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, this.shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, this.shader(gl.FRAGMENT_SHADER, frag));
    gl.bindAttribLocation(prog, 0, "aPos");
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "Shader gagal");
    gl.useProgram(prog);
    const loc: Program["loc"] = {};
    const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(prog, i)!.name;
      loc[name] = gl.getUniformLocation(prog, name);
      if (name in UNITS) gl.uniform1i(loc[name], UNITS[name]);
    }
    return { prog, loc };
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
  upload(image: TexImageSource, grey = false, into: WebGLTexture | null = null): WebGLTexture {
    const gl = this.gl;
    const tex = into ?? gl.createTexture()!;
    const format = grey ? gl.LUMINANCE : gl.RGBA;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (into) {
      // tekstur lama yang ukurannya sama cukup ditimpa, jauh lebih ringan daripada dibuat ulang
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, format, gl.UNSIGNED_BYTE, image);
      return tex;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, format, format, gl.UNSIGNED_BYTE, image);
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
    const load = (url?: string) => (url ? openImage(url).catch(() => null) : Promise.resolve(null));
    return Promise.all([load(info.img), load(info.map), load(info.dep)]).then(([img, map, dep]) => {
      // kuncinya bisa sudah dilepas selagi gambarnya dimuat
      const kept = this.tex.get(key) === entry;
      if (kept && img && !this.lost) {
        entry.img = this.upload(img);
        entry.map = map ? this.upload(map, true) : null;
        entry.dep = dep ? this.upload(dep, true) : null;
        entry.state = "ready";
      } else if (kept) {
        entry.state = "error";
      }
      for (const image of [img, map, dep]) if (image) closeImage(image);
      if (entry.state === "ready") this.onReady(key);
    });
  }

  /** Buang satu tekstur yang dibuat lewat upload(). */
  free(tex: WebGLTexture | null): void {
    if (tex) this.gl.deleteTexture(tex);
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
    const bind = (unit: number, tex: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
    };
    gl.clearColor(0.047, 0.043, 0.039, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    let complete = true;
    for (const layer of layers) {
      const spin = layer.spin ?? null;
      const tex = spin ? null : this.tex.get(layer.tex);
      if (!spin && (!tex || tex.state !== "ready" || !tex.img)) {
        complete = false;
        continue;
      }
      if (layer.alpha <= 0.002) continue;
      const { prog, loc: L } = spin ? this.turn : this.photo;
      gl.useProgram(prog);
      const { rect, cam } = layer;
      const size = layer.size ?? dims(layer.tex);
      const su = rect.w / (size.w * cam.scale);
      const sv = rect.h / (size.h * cam.scale);
      gl.uniform4f(L.uRect, rect.x / W, rect.y / H, rect.w / W, rect.h / H);
      gl.uniform4f(L.uUv, cam.cu - su / 2, cam.cv - sv / 2, cam.cu + su / 2, cam.cv + sv / 2);
      gl.uniform1f(L.uAlpha, layer.alpha);
      gl.uniform1f(L.uShade, layer.shade);
      gl.uniform4f(L.uWipe, layer.wipe === null ? 1 : layer.wipe, layer.span[0], layer.span[1], -0.22);
      const state = spin || tex?.map ? paint(layer.tex) : null;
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
      if (spin) {
        const next = spin.b ?? spin.a;
        const feather = layer.feather ?? [0, 0];
        const moving = spin.b !== null && spin.field !== null;
        gl.uniform1f(L.uT, spin.b ? spin.t : 0);
        gl.uniform4f(L.uCell, ...spin.cell);
        gl.uniform2f(L.uGain, moving ? spin.gain[0] : 0, moving ? spin.gain[1] : 0);
        gl.uniform2f(L.uHalf, spin.half[0], spin.half[1]);
        gl.uniform2f(L.uFeather, feather[0], feather[1]);
        bind(0, spin.a.img);
        bind(1, spin.a.map);
        bind(2, next.img);
        bind(3, next.map);
        bind(4, spin.field ?? this.grey);
      } else {
        const k = layer.still ?? 1;
        gl.uniform2f(L.uPar, par[0] * k, par[1] * k);
        bind(0, tex!.img!);
        bind(1, tex!.map ?? this.blank);
        bind(2, tex!.dep ?? this.grey);
      }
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
