/**
 * Susunan film: dari posisi gulir (u) ke daftar lapisan gambar yang digambar di kanvas.
 * Berkas ini murni hitungan, tanpa DOM, supaya bisa diuji.
 */
import type { SpinDraw } from "./gl.ts";

export type StopKind = "hero" | "car" | "outro";

export interface Stop {
  kind: StopKind;
  /** Indeks hall 0..2 untuk mobil. */
  hall: number;
  /** Urutan mobil di dalam hall, 0..2. */
  slot: number;
  /** Kunci tekstur: "atrium", id mobil, atau "outro". */
  tex: string;
}

/** Atrium, lalu sembilan mobil berurutan hall demi hall, lalu penutup. */
export function buildStops(halls: { cars: string[] }[]): Stop[] {
  const stops: Stop[] = [{ kind: "hero", hall: -1, slot: 0, tex: "atrium" }];
  halls.forEach((hall, h) => {
    hall.cars.forEach((id, slot) => stops.push({ kind: "car", hall: h, slot, tex: id }));
  });
  stops.push({ kind: "outro", hall: -1, slot: 0, tex: "outro" });
  return stops;
}

/** Bagian gulir tempat sebuah perhentian diam, lalu berpindah ke perhentian berikutnya. */
export const HOLD = 0.3;
export const SETTLE = 0.86;

export interface Phase {
  /** Perhentian asal. */
  k: number;
  /** Kemajuan perpindahan ke k + 1, 0 saat masih diam. */
  t: number;
}

export function phaseOf(u: number, last: number): Phase {
  const clamped = Math.min(Math.max(u, 0), last);
  const base = Math.floor(clamped);
  const frac = clamped - base;
  if (base >= last) return { k: last, t: 0 };
  if (frac >= SETTLE) return { k: base + 1, t: 0 };
  if (frac <= HOLD) return { k: base, t: 0 };
  return { k: base, t: (frac - HOLD) / (SETTLE - HOLD) };
}

/** Seberapa terlihat teks sebuah perhentian (0..1). */
export function presence(u: number, k: number, last: number): number {
  const { k: from, t } = phaseOf(u, last);
  if (from === k) return t === 0 ? 1 : 1 - smooth(t / 0.34);
  if (from === k - 1 && t > 0) return smooth((t - 0.62) / 0.38);
  return 0;
}

/** Perhentian yang sedang dianggap aktif untuk navigasi. */
export function activeStop(u: number, last: number): number {
  const { k, t } = phaseOf(u, last);
  return t > 0.5 ? Math.min(k + 1, last) : k;
}

/** Posisi gulir tempat sebuah perhentian sudah tenang. */
export function restOf(k: number): number {
  return k === 0 ? 0 : k - 0.02;
}

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(Math.max(x, lo), hi);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
export const easeInOut = (x: number) => {
  const t = clamp(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Kamera: titik gambar (cu, cv) di tengah kotak, dengan skala piksel layar per piksel gambar. */
export interface Cam {
  cu: number;
  cv: number;
  scale: number;
}

export interface Dims {
  w: number;
  h: number;
  /** Kotak mobil ternormalisasi: x, y, lebar, tinggi. */
  box: [number, number, number, number];
}

export interface Layer {
  tex: string;
  rect: Rect;
  cam: Cam;
  alpha: number;
  /** 0 = terang penuh, 1 = hitam. */
  shade: number;
  /** Sapuan diagonal saat mobil berganti, null bila utuh. */
  wipe: number | null;
  /** Rentang sapuan di layar (0..1) mengikuti badan mobil. */
  span: [number, number];
  /** Terisi bila lapisan ini mobil yang sedang diputar, bukan foto hall. */
  spin?: SpinDraw;
  /** Ukuran gambar bila berbeda dari tekstur kuncinya. */
  size?: { w: number; h: number };
  /** Tepi atas dan bawah yang memudar, 0..1 dari tinggi gambar. Atas negatif: gambarnya dicerminkan ke atas. */
  feather?: [number, number];
  /** Pengali paralaks kursor, 1 bila kosong. */
  still?: number;
}

/** Satu barisan mobil di foto atrium: pusat dan lebarnya, ternormalisasi terhadap foto. */
export interface Row {
  cx: number;
  cy: number;
  w: number;
}

/** Barisan mobil terdepan di foto atrium lebar: tujuan kamera saat pembuka digulir. */
const FRONT_ROW: Row = { cx: 0.544, cy: 0.742, w: 0.5875 };

/** Foto atrium tegak adalah potongan foto lebar, dari 15,8% sampai 82,7% lebarnya. */
const TALL_CROP = { x0: 0.158, w: 0.669 };

export function frontRow(portrait: boolean): Row {
  if (!portrait) return FRONT_ROW;
  return { cx: (FRONT_ROW.cx - TALL_CROP.x0) / TALL_CROP.w, cy: FRONT_ROW.cy, w: FRONT_ROW.w / TALL_CROP.w };
}

export interface Env {
  W: number;
  H: number;
  /** Tinggi area antarmuka. Di ponsel bisa lebih pendek dari H selama bilah peramban tampil. */
  uiH: number;
  /** Tinggi header yang menutupi sisi atas panggung. */
  inset: number;
  portrait: boolean;
  /** Tinggi bidang gambar mobil pada layar tegak. */
  topH: number;
  dims: (tex: string) => Dims;
  /** Barisan mobil terdepan di foto atrium yang sedang dipakai. */
  row: Row;
}

export interface Frame {
  layers: Layer[];
}

export function cover(rect: Rect, dims: Dims): number {
  return Math.max(rect.w / dims.w, rect.h / dims.h);
}

/** Pastikan kotak selalu tertutup gambar: skala minimal dan pusat tidak keluar bingkai. */
export function resolve(cam: Cam, rect: Rect, dims: Dims): Cam {
  const scale = Math.max(cam.scale, cover(rect, dims));
  const su = rect.w / (dims.w * scale);
  const sv = rect.h / (dims.h * scale);
  return {
    scale,
    cu: clamp(cam.cu, su / 2, 1 - su / 2),
    cv: clamp(cam.cv, sv / 2, 1 - sv / 2),
  };
}

export function mixCam(a: Cam, b: Cam, t: number): Cam {
  return { cu: lerp(a.cu, b.cu, t), cv: lerp(a.cv, b.cv, t), scale: a.scale * Math.pow(b.scale / a.scale, t) };
}

function centreOf(dims: Dims): [number, number] {
  return [dims.box[0] + dims.box[2] / 2, dims.box[1] + dims.box[3] / 2];
}

/** Titik fokus bersama satu hall, supaya tiga mobilnya berbagi bingkai yang sama persis. */
export function hallFocus(env: Env, cars: string[]): [number, number] {
  let x = 0;
  let y = 0;
  for (const id of cars) {
    const [cx, cy] = centreOf(env.dims(id));
    x += cx;
    y += cy;
  }
  return [x / cars.length, y / cars.length];
}

export function fullRect(env: Env): Rect {
  return env.portrait ? { x: 0, y: 0, w: env.W, h: env.topH } : { x: 0, y: 0, w: env.W, h: env.H };
}

/** Bingkai mobil satu layar penuh. Sama untuk ketiga mobil dalam satu hall, dan diam selama digulir. */
export function carCam(env: Env, cars: string[], tex: string): Cam {
  const dims = env.dims(tex);
  const rect = fullRect(env);
  const scale = cover(rect, dims);
  const [fx, fy] = hallFocus(env, cars);
  const ax = env.portrait ? 0.5 : 0.645;
  const ay = env.portrait ? 0.54 : 0.57;
  return resolve(
    {
      scale,
      cu: fx - ((ax - 0.5) * rect.w) / (dims.w * scale),
      cv: fy - ((ay - 0.5) * rect.h) / (dims.h * scale),
    },
    rect,
    dims,
  );
}

function spanOf(rect: Rect, cam: Cam, dims: Dims, W: number): [number, number] {
  const mid = rect.x + rect.w / 2;
  const x0 = mid + (dims.box[0] - cam.cu) * dims.w * cam.scale;
  const x1 = mid + (dims.box[0] + dims.box[2] - cam.cu) * dims.w * cam.scale;
  return [x0 / W, x1 / W];
}

function layer(tex: string, rect: Rect, cam: Cam, extra: Partial<Layer> = {}): Layer {
  return { tex, rect, cam, alpha: 1, shade: 0, wipe: null, span: [0, 1], ...extra };
}

export interface Script {
  stops: Stop[];
  halls: { cars: string[] }[];
}

/** Kamera atrium saat pembuka: nyaris diam, hanya bernapas pelan. */
function heroCam(env: Env, u: number): Cam {
  const dims = env.dims("atrium");
  const rect: Rect = { x: 0, y: 0, w: env.W, h: env.H };
  const p = smooth(u / HOLD);
  const scale = cover(rect, dims) * (1 + 0.03 * p);
  const cu = env.portrait ? lerp(0.36, 0.5, p) : 0.5;
  return resolve({ scale, cu, cv: env.portrait ? 0.55 : 0.52 }, rect, dims);
}

const ROW_ZOOM_MAX = 2.7;

/** Kamera atrium yang maju sampai barisan mobil terdepan mengisi layar. */
export function rowCam(env: Env, push = 1): Cam {
  const dims = env.dims("atrium");
  const rect: Rect = { x: 0, y: 0, w: env.W, h: env.H };
  const base = cover(rect, dims);
  const fit = (0.9 * env.W) / (env.row.w * dims.w);
  const scale = clamp(fit, base * (env.portrait ? 1.4 : 1.18), base * ROW_ZOOM_MAX) * push;
  const ay = env.portrait ? 0.5 : 0.57;
  return resolve({ scale, cu: env.row.cx, cv: env.row.cy - ((ay - 0.5) * rect.h) / (dims.h * scale) }, rect, dims);
}

function atriumLayer(env: Env, cam: Cam, extra: Partial<Layer> = {}): Layer {
  const rect: Rect = { x: 0, y: 0, w: env.W, h: env.H };
  return layer("atrium", rect, resolve(cam, rect, env.dims("atrium")), extra);
}

function outroLayer(env: Env, alpha: number): Layer {
  const dims = env.dims("outro");
  const rect: Rect = { x: 0, y: 0, w: env.W, h: env.H };
  const scale = cover(rect, dims) * 1.04;
  const [cx, cy] = centreOf(dims);
  const ay = env.portrait ? 0.6 : 0.56;
  return layer(
    "outro",
    rect,
    resolve({ scale, cu: cx, cv: cy - ((ay - 0.5) * rect.h) / (dims.h * scale) }, rect, dims),
    { alpha },
  );
}

function carLayer(env: Env, script: Script, stop: Stop): Layer {
  const cars = script.halls[stop.hall].cars;
  const rect = fullRect(env);
  const cam = carCam(env, cars, stop.tex);
  return layer(stop.tex, rect, cam, { span: spanOf(rect, cam, env.dims(stop.tex), env.W) });
}

/**
 * Jalan ceritanya: kamera maju satu kali, dari seluruh atrium ke barisan mobil terdepan, lalu larut
 * ke mobil pertama. Sesudah itu tiap gulir langsung berganti ke mobil berikutnya lewat sapuan,
 * tanpa gerak kamera lagi. Di dalam satu hall sapuannya selebar badan mobil (latarnya sama);
 * saat pindah hall sapuannya selebar layar.
 */
export function compose(u: number, env: Env, script: Script): Frame {
  const last = script.stops.length - 1;
  const { k, t } = phaseOf(u, last);
  const from = script.stops[k];
  const to = script.stops[Math.min(k + 1, last)];
  const layers: Layer[] = [];

  // lapisan dasar: perhentian asal
  if (from.kind === "hero") {
    // kamera maju sejak gulir pertama; di layar tegak atrium digelapkan menjelang akhir karena
    // foto mobil hanya menutup bagian atas layar
    const cam = mixCam(heroCam(env, u), rowCam(env, 1.06), smooth(u / SETTLE));
    layers.push(atriumLayer(env, cam, { shade: env.portrait ? smooth((t - 0.6) / 0.4) : 0 }));
  } else if (from.kind === "car") {
    layers.push(carLayer(env, script, from));
  } else {
    layers.push(outroLayer(env, 1));
  }

  // lapisan masuk: perhentian tujuan
  if (t > 0) {
    if (to.kind === "car") {
      const next = carLayer(env, script, to);
      if (from.kind === "hero") {
        next.alpha = smooth((t - 0.5) / 0.5);
      } else {
        next.wipe = easeInOut(t);
        if (from.hall !== to.hall) next.span = [0, 1];
      }
      layers.push(next);
    } else if (to.kind === "outro") {
      layers.push(outroLayer(env, easeInOut(t)));
    }
  }

  return { layers };
}
