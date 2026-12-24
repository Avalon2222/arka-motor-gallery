/**
 * Susunan film: dari posisi gulir (u) ke daftar lapisan gambar yang digambar di kanvas.
 * Berkas ini murni hitungan, tanpa DOM, supaya bisa diuji.
 */

export type StopKind = "hero" | "hall" | "car" | "outro";

export interface Stop {
  kind: StopKind;
  /** Indeks hall 0..2 untuk hall dan mobil. */
  hall: number;
  /** Urutan mobil di dalam hall, 0..2. */
  slot: number;
  /** Kunci tekstur: "atrium", id mobil, atau "outro". */
  tex: string;
}

export function buildStops(halls: { cars: string[] }[]): Stop[] {
  const stops: Stop[] = [{ kind: "hero", hall: -1, slot: 0, tex: "atrium" }];
  halls.forEach((hall, h) => {
    stops.push({ kind: "hall", hall: h, slot: 0, tex: hall.cars[0] });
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
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);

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
}

/** Satu barisan mobil di foto atrium: pusat dan lebarnya, ternormalisasi terhadap foto. */
export interface Row {
  cx: number;
  cy: number;
  w: number;
}

/** Barisan depan milik Hall I, barisan tengah Hall II, barisan belakang Hall III. */
const ROWS_WIDE: Row[] = [
  { cx: 0.544, cy: 0.742, w: 0.5875 },
  { cx: 0.623, cy: 0.603, w: 0.353 },
  { cx: 0.679, cy: 0.552, w: 0.25 },
];

/** Foto atrium tegak adalah potongan foto lebar, dari 15,8% sampai 82,7% lebarnya. */
const TALL_CROP = { x0: 0.158, w: 0.669 };

export function atriumRows(portrait: boolean): Row[] {
  if (!portrait) return ROWS_WIDE;
  return ROWS_WIDE.map((row) => ({ cx: (row.cx - TALL_CROP.x0) / TALL_CROP.w, cy: row.cy, w: row.w / TALL_CROP.w }));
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
  /** Bobot lebar tiga panel hall (jumlahnya 3). */
  weights: [number, number, number];
  /** Barisan mobil di foto atrium yang sedang dipakai. */
  rows: Row[];
}

export interface Frame {
  layers: Layer[];
  /** Kotak tiga panel hall yang sedang tampil, untuk menempatkan label HTML. */
  panels: { hall: number; rects: Rect[]; alpha: number } | null;
}

const GAP = 3;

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

export function mixRect(a: Rect, b: Rect, t: number): Rect {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) };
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

/** Bingkai mobil satu layar penuh. Sama untuk ketiga mobil dalam satu hall. */
export function carCam(env: Env, cars: string[], tex: string, zoom: number): Cam {
  const dims = env.dims(tex);
  const rect = fullRect(env);
  const scale = cover(rect, dims) * zoom;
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

/** Kotak tiga panel hall: tiga kolom di layar lebar, tiga pita di layar tegak. */
export function panelRects(env: Env): Rect[] {
  if (env.portrait) {
    const h = (env.uiH - env.inset - 2 * GAP) / 3;
    return [0, 1, 2].map((i) => ({ x: 0, y: env.inset + i * (h + GAP), w: env.W, h }));
  }
  const usable = env.W - 2 * GAP;
  const rects: Rect[] = [];
  let x = 0;
  for (let i = 0; i < 3; i++) {
    const w = (usable * env.weights[i]) / 3;
    rects.push({ x, y: 0, w, h: env.H });
    x += w + GAP;
  }
  return rects;
}

/** Bingkai mobil di dalam panel hall. */
export function panelCam(env: Env, tex: string, rect: Rect, zoom = 1): Cam {
  const dims = env.dims(tex);
  const [cx, cy] = centreOf(dims);
  const fit = env.portrait ? (0.9 * rect.w) / (dims.box[2] * dims.w) : 0;
  const scale = Math.max(cover(rect, dims), fit) * zoom;
  const ay = env.portrait ? 0.56 : 0.6;
  return resolve({ scale, cu: cx, cv: cy - ((ay - 0.5) * rect.h) / (dims.h * scale) }, rect, dims);
}

/**
 * Di layar tegak, pita teratas diteruskan ke balik header dan pita terbawah sampai tepi panggung.
 * Labelnya tetap memakai kotak asli, jadi tidak pernah tertutup bilah peramban.
 */
export function bleed(env: Env, rect: Rect, cam: Cam, dims: Dims, i: number): { rect: Rect; cam: Cam } {
  if (!env.portrait) return { rect, cam };
  const up = i === 0 ? env.inset : 0;
  const down = i === 2 ? Math.max(0, env.H - env.uiH) : 0;
  if (up + down <= 0) return { rect, cam };
  const tall: Rect = { x: rect.x, y: rect.y - up, w: rect.w, h: rect.h + up + down };
  const cv = cam.cv + (down - up) / 2 / (dims.h * cam.scale);
  return { rect: tall, cam: resolve({ ...cam, cv }, tall, dims) };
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

/** Zoom pelan sepanjang satu hall, terus maju melewati tiga mobilnya. */
function hallZoom(u: number, firstCar: number): number {
  return 1 + 0.06 * clamp((u - (firstCar - 0.2)) / 2.65);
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

/** Kamera atrium yang maju sampai satu barisan mobil mengisi layar. Barisan = hall. */
export function rowCam(env: Env, hall: number, push = 1): Cam {
  const dims = env.dims("atrium");
  const rect: Rect = { x: 0, y: 0, w: env.W, h: env.H };
  const row = env.rows[hall];
  const base = cover(rect, dims);
  const fit = (0.9 * env.W) / (row.w * dims.w);
  const scale = clamp(fit, base * (env.portrait ? 1.4 : 1.18), base * ROW_ZOOM_MAX) * push;
  const ay = env.portrait ? 0.5 : 0.57;
  return resolve({ scale, cu: row.cx, cv: row.cy - ((ay - 0.5) * rect.h) / (dims.h * scale) }, rect, dims);
}

function atriumLayer(env: Env, cam: Cam, extra: Partial<Layer> = {}): Layer {
  const rect: Rect = { x: 0, y: 0, w: env.W, h: env.H };
  return layer("atrium", rect, resolve(cam, rect, env.dims("atrium")), extra);
}

function outroLayer(env: Env, u: number, last: number, alpha: number): Layer {
  const dims = env.dims("outro");
  const rect: Rect = { x: 0, y: 0, w: env.W, h: env.H };
  const p = clamp((u - (last - 1 + HOLD)) / (1 - HOLD));
  const scale = cover(rect, dims) * (1.12 - 0.08 * easeOut(p));
  const [cx, cy] = centreOf(dims);
  const ay = env.portrait ? 0.6 : 0.56;
  return layer(
    "outro",
    rect,
    resolve({ scale, cu: cx, cv: cy - ((ay - 0.5) * rect.h) / (dims.h * scale) }, rect, dims),
    { alpha },
  );
}

function carLayer(env: Env, script: Script, stop: Stop, u: number, firstCar: number, pull = 1): Layer {
  const cars = script.halls[stop.hall].cars;
  const rect = fullRect(env);
  const cam = carCam(env, cars, stop.tex, Math.max(1, hallZoom(u, firstCar) * pull));
  return layer(stop.tex, rect, cam, { span: spanOf(rect, cam, env.dims(stop.tex), env.W) });
}

/** Zoom panel hall saat diam. */
const PANEL_ZOOM = 1.03;

/** Tiga panel hall: diam (emerge = 1) atau sedang muncul satu per satu di atas foto atrium. */
function hallLayers(env: Env, script: Script, hall: number, emerge: number, breathe: number): { layers: Layer[]; rects: Rect[] } {
  const cars = script.halls[hall].cars;
  const rects = panelRects(env);
  const layers: Layer[] = [];
  cars.forEach((id, i) => {
    const e = smooth((emerge - i * 0.14) / 0.72);
    const cam = panelCam(env, id, rects[i], 1 + (PANEL_ZOOM - 1) * e + 0.025 * breathe);
    const b = bleed(env, rects[i], cam, env.dims(id), i);
    layers.push(layer(id, b.rect, b.cam, { alpha: e }));
  });
  return { layers, rects };
}

export function compose(u: number, env: Env, script: Script): Frame {
  const last = script.stops.length - 1;
  const { k, t } = phaseOf(u, last);
  const from = script.stops[k];
  const to = script.stops[Math.min(k + 1, last)];
  const firstCarOf = (hall: number) => script.stops.findIndex((s) => s.kind === "car" && s.hall === hall);
  /** Napas pelan panel hall, menerus dari saat muncul sampai ditinggalkan. */
  const breatheOf = (hallStop: number) => clamp((u - (hallStop - 0.5)) / 1.4);
  const layers: Layer[] = [];
  let panels: Frame["panels"] = null;
  /** Menjelang akhir perpindahan, atrium digelapkan supaya celah antarpanel tidak berkedip. */
  const dusk = smooth((t - 0.7) / 0.3);

  // lapisan dasar: perhentian asal
  if (from.kind === "hero") {
    // kamera maju dari seluruh atrium ke barisan depan, mulai sejak gulir pertama
    const cam = mixCam(heroCam(env, u), rowCam(env, 0, 1.06), smooth(u / SETTLE));
    layers.push(atriumLayer(env, cam, { shade: dusk }));
  }
  if (from.kind === "outro") layers.push(outroLayer(env, u, last, 1));
  if (from.kind === "car") {
    if (t > 0 && to.kind === "hall") {
      // mundur dari mobil, kembali ke atrium, lalu maju ke barisan hall berikutnya
      const out = smooth(t / 0.42);
      layers.push(carLayer(env, script, from, u, firstCarOf(from.hall), 1 - 0.045 * out));
      const cam = mixCam(rowCam(env, from.hall, 1.12), rowCam(env, to.hall, 1.06), easeInOut(t));
      layers.push(atriumLayer(env, cam, { alpha: out, shade: dusk }));
    } else {
      layers.push(carLayer(env, script, from, u, firstCarOf(from.hall)));
    }
  }

  if (from.kind === "hall") {
    const cars = script.halls[from.hall].cars;
    const breathe = breatheOf(k);
    if (t === 0) {
      const built = hallLayers(env, script, from.hall, 1, breathe);
      layers.push(...built.layers);
      panels = { hall: from.hall, rects: built.rects, alpha: 1 };
    } else {
      // panel pertama melebar jadi satu layar, dua lainnya terdorong keluar
      const e = easeInOut(t);
      const rects = panelRects(env);
      const full = fullRect(env);
      const first = mixRect(rects[0], full, e);
      const zoom = PANEL_ZOOM + 0.025 * breathe;
      const camA = panelCam(env, cars[0], rects[0], zoom);
      const camB = carCam(env, cars, cars[0], hallZoom(u, k + 1));
      const cam = resolve(mixCam(camA, camB, e), first, env.dims(cars[0]));
      const shown: Rect[] = [first];
      for (let i = 2; i >= 1; i--) {
        const base = rects[i];
        const rect = env.portrait
          ? { ...base, y: base.y + (first.y + first.h - (rects[0].y + rects[0].h)) + e * env.H * 0.5 }
          : { ...base, x: base.x + (first.x + first.w - (rects[0].x + rects[0].w)) };
        shown[i] = rect;
        const b = bleed(env, rect, panelCam(env, cars[i], base, zoom), env.dims(cars[i]), i);
        layers.push(layer(cars[i], b.rect, b.cam, { alpha: env.portrait ? 1 - smooth(e * 1.5) : 1, shade: 0.35 * e }));
      }
      layers.push(layer(cars[0], first, cam, { span: spanOf(first, cam, env.dims(cars[0]), env.W) }));
      panels = { hall: from.hall, rects: shown, alpha: 1 - smooth(t / 0.3) };
    }
  }

  // lapisan masuk: perhentian tujuan
  if (t > 0) {
    if (to.kind === "hall") {
      const start = from.kind === "hero" ? 0.4 : 0.46;
      const built = hallLayers(env, script, to.hall, clamp((t - start) / (1 - start)), breatheOf(k + 1));
      layers.push(...built.layers);
      panels = { hall: to.hall, rects: built.rects, alpha: smooth((t - 0.72) / 0.28) };
    } else if (to.kind === "car" && from.kind === "car") {
      const next = carLayer(env, script, to, u, firstCarOf(to.hall));
      next.wipe = easeInOut(t);
      layers.push(next);
    } else if (to.kind === "outro") {
      layers.push(outroLayer(env, u, last, easeInOut(t)));
    }
  }

  return { layers, panels };
}
