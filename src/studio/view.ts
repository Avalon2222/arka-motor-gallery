/**
 * Hitungan murni untuk studio: jendela pandang di dalam foto hall, urutan muat bingkai putaran,
 * dan gerak putaran setelah dilepas.
 *
 * Dunia diukur dalam piksel foto hall (lebar 2220). Bingkai putaran menempati jendela 16:9
 * selebar foto, mulai dari y0. Bingkai "home" sama persis dengan foto hall di jendela itu.
 */

export const WORLD_W = 2220;
export const WINDOW_H = (WORLD_W * 9) / 16;

export interface SpinMeta {
  /** Jumlah bingkai. */
  n: number;
  w: number;
  h: number;
  /** Tepi atas jendela 16:9 di foto hall. */
  y0: number;
  /** true bila putarannya lingkaran penuh, false bila busur dengan dua ujung. */
  loop: boolean;
  /** "front" bila busurnya baru mencakup sisi depan sampai samping depan; kosong bila sampai ke belakang. */
  arc?: "front";
  /** Sisi moncong di foto hall. "right" berarti nomor bingkai naik saat sisi yang menghadap kamera bergerak ke kanan. */
  nose?: "right";
  /** Pusat mobil per bingkai, 0..1 dari lebar jendela. */
  cx: number[];
  /** Setengah lebar mobil yang terlebar, 0..1 dari lebar jendela. */
  half: number;
  top: number;
  bottom: number;
  /** Bingkai yang sudutnya sama dengan foto hall. */
  home: number;
  /** Lembar medan gerak antarbingkai (gerak.webp): susunan sel dan gerak terbesarnya, 0..1 dari ukuran bingkai. */
  field: { cols: number; rows: number; gain: [number, number] };
}

/** Letak mobil di dalam jendela 16:9, semua 0..1 terhadap jendela kecuali y0. */
export interface Win {
  y0: number;
  cx: number;
  half: number;
  top: number;
  bottom: number;
}

export interface View {
  /** Piksel layar per piksel dunia. */
  scale: number;
  /** Titik dunia di tengah panggung. */
  cx: number;
  cy: number;
  /** Rentang badan mobil di layar, 0..1 dari lebar panggung. */
  span: [number, number];
}

const clamp = (value: number, lo: number, hi: number) => Math.min(Math.max(value, lo), Math.max(lo, hi));

/** Jendela untuk mobil yang belum punya putaran: dihitung dari kotak mobil di foto hall. */
export function winFromBox(box: [number, number, number, number], plateH: number): Win {
  const mid = (box[1] + box[3] / 2) * plateH;
  const y0 = Math.round(clamp(mid - 0.52 * WINDOW_H, 0, plateH - WINDOW_H));
  return {
    y0,
    cx: box[0] + box[2] / 2,
    half: box[2] / 2 + 0.012,
    top: (box[1] * plateH - y0) / WINDOW_H,
    bottom: ((box[1] + box[3]) * plateH - y0) / WINDOW_H,
  };
}

/** Jendela pada posisi putaran tertentu; pusat mobil diinterpolasi supaya geseran layar sempit tetap halus. */
export function winAt(spin: SpinMeta, pos: number): Win {
  const p = clamp(pos, 0, spin.n - 1);
  const i = Math.floor(p);
  const j = Math.min(i + 1, spin.n - 1);
  const cx = spin.cx[i] + (spin.cx[j] - spin.cx[i]) * (p - i);
  return { y0: spin.y0, cx, half: spin.half, top: spin.top, bottom: spin.bottom };
}

/**
 * Pandangan yang menutup seluruh panggung tanpa keluar dari jendela.
 * left: lebar panel teks di sisi kiri (piksel); mobil ditaruh di tengah ruang yang tersisa selama masih muat.
 */
export function viewFor(W: number, H: number, win: Win, left = 0): View {
  const scale = Math.max(W / WORLD_W, H / WINDOW_H);
  const fw = WORLD_W * scale;
  const fh = WINDOW_H * scale;
  const car = win.cx * fw;
  const half = win.half * fw;
  let x0 = left + (W - left) / 2 - car;
  if (left > 0) x0 = Math.min(x0, W - 10 - (car + half));
  x0 = clamp(x0, W - fw, 0);
  const mid = ((win.top + win.bottom) / 2) * fh;
  const y0 = clamp(H * 0.53 - mid, H - fh, 0);
  return {
    scale,
    cx: (W / 2 - x0) / scale,
    cy: win.y0 + (H / 2 - y0) / scale,
    span: [(x0 + car - half) / W, (x0 + car + half) / W],
  };
}

/**
 * Urutan muat: dari bingkai home merambat ke luar. Putaran hanya berjalan melewati bingkai yang
 * bersebelahan, jadi yang harus ada lebih dulu selalu tetangga terdekat.
 */
export function loadOrder(n: number, home: number): number[] {
  const out = [home];
  for (let d = 1; d < n; d++) {
    if (home + d < n) out.push(home + d);
    if (home - d >= 0) out.push(home - d);
  }
  return out;
}

/** Jarak geser (piksel) untuk satu bingkai: satu sapuan jari di ponsel kira-kira menghabiskan seluruh busur. */
export function pxPerFrame(W: number, n: number): number {
  return clamp((W * 0.86) / n, 7, 22);
}

/** Arah bingkai untuk geseran ke kanan, supaya sisi mobil yang menghadap kamera selalu ikut jari. */
export function dragSense(spin: SpinMeta): 1 | -1 {
  return spin.nose === "right" ? 1 : -1;
}

/** Lama luncuran setelah dilepas (detik); luncurannya sendiri meluruh secara eksponensial. */
export const GLIDE_S = 0.32;

/**
 * Tempat mobil akan berhenti bila dilepas di pos dengan kecepatan vel (bingkai per detik).
 * Selalu bingkai utuh, dan di dekat home ditarik ke home supaya foto tajamnya kembali.
 */
export function landing(pos: number, vel: number, n: number, home: number): number {
  const to = clamp(pos + vel * GLIDE_S, 0, n - 1);
  return Math.abs(to - home) < 1.4 ? home : Math.round(to);
}

/**
 * Seberapa jauh pos boleh bergerak menuju want: berhenti di bingkai terakhir yang sudah siap,
 * supaya gerak menunggu dan tidak pernah meloncati sudut.
 */
export function advance(pos: number, want: number, has: (i: number) => boolean): number {
  let p = pos;
  while (p !== want) {
    const up = want > p;
    const i = up ? Math.floor(p) : Math.ceil(p) - 1;
    if (!has(i) || !has(i + 1)) return p;
    const edge = up ? i + 1 : i;
    p = up ? Math.min(want, edge) : Math.max(want, edge);
  }
  return p;
}

/** Ayunan petunjuk: ke sisi busur yang lebih panjang, paling banyak enam bingkai. */
export const SWING_MS = 2600;

export function swingReach(spin: SpinMeta): number {
  const after = spin.n - 1 - spin.home;
  return after >= spin.home ? Math.min(6, after) : -Math.min(6, spin.home);
}

/** Letak ayunan pada waktu p (0..1): berangkat dan kembali pelan, tanpa hentakan di kedua ujungnya. */
export function swingAt(spin: SpinMeta, p: number): number {
  const s = Math.sin(Math.PI * clamp(p, 0, 1));
  return spin.home + swingReach(spin) * s * s;
}

/** Kamera di dalam foto hall: titik tengah dunia dan piksel layar per piksel dunia. */
export interface WorldCam {
  cx: number;
  cy: number;
  scale: number;
}

/**
 * Kamera film selama mobil diputar. Di sudut awal sama persis dengan kamera foto hall; makin jauh
 * diputar, layar yang sempit mundur dan mengikuti mobil secukupnya supaya bodinya tetap utuh.
 * Hanya bergantung pada sudut, jadi tidak ada gerak kamera yang berjalan sendiri.
 *
 * left: lebar panel teks di sisi kiri (piksel). Bila ada, mobil digeser ke ruang di kanannya, dan
 * kamera boleh melewati tepi foto sedikit (sisanya dicerminkan penggambar, tersembunyi di balik panel).
 */
export function turnCam(base: WorldCam, w: number, spin: SpinMeta, pos: number, left = 0): WorldCam {
  const away = clamp(Math.abs(pos - spin.home) / 10, 0, 1);
  const t = away * away * (3 - 2 * away);
  const win = winAt(spin, pos);
  const half = win.half * WORLD_W;
  const least = (w / WORLD_W) * (left > 0 ? 0.87 : 1);
  const fit = Math.min(base.scale, Math.max((w - left) / (2 * half * 1.04), least));
  const scale = base.scale * Math.pow(fit / base.scale, t);
  // tinggi mobil di layar ditahan di tempatnya
  const mid = win.y0 + ((win.top + win.bottom) / 2) * WINDOW_H;
  const cy = mid - ((mid - base.cy) * base.scale) / scale;
  const seen = w / (2 * scale);
  const car = win.cx * WORLD_W;
  const goal = clamp(base.cx, car + half * 1.02 - seen, car - half * 1.02 + seen - left / scale);
  // melewati tepi hanya ke kiri: di kanan mobilnya sendiri yang akan tercermin
  const spare = left > 0 ? 0.13 * WORLD_W : 0;
  return { scale, cx: Math.min(Math.max(base.cx + (goal - base.cx) * t, seen - spare), WORLD_W - seen), cy };
}
