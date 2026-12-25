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
  /** Pusat mobil per bingkai, 0..1 dari lebar jendela. */
  cx: number[];
  /** Setengah lebar mobil yang terlebar, 0..1 dari lebar jendela. */
  half: number;
  top: number;
  bottom: number;
  /** Bingkai yang sudutnya sama dengan foto hall. */
  home: number;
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
 * Urutan muat: bingkai home, lalu putaran kasar di seluruh busur, lalu rapat di sekitar home
 * (untuk ayunan petunjuk), baru sisanya makin rapat.
 */
export function loadOrder(n: number, home: number): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  const push = (i: number) => {
    if (i < 0 || i >= n || seen.has(i)) return;
    seen.add(i);
    out.push(i);
  };
  const sweep = (stride: number, reach: number) => {
    for (let d = stride; d <= reach; d += stride) {
      push(home + d);
      push(home - d);
    }
  };
  push(home);
  sweep(8, n);
  sweep(1, 8);
  for (const stride of [4, 2, 1]) sweep(stride, n);
  return out;
}

/** Bingkai siap pakai yang paling dekat dengan yang diminta, atau -1 bila belum ada satu pun. */
export function nearestReady(ready: boolean[], want: number): number {
  for (let d = 0; d < ready.length; d++) {
    if (ready[want - d]) return want - d;
    if (ready[want + d]) return want + d;
  }
  return -1;
}

/** Jarak geser (piksel) untuk satu bingkai: satu sapuan jari di ponsel kira-kira menghabiskan seluruh busur. */
export function pxPerFrame(W: number, n: number): number {
  return clamp((W * 0.86) / n, 7, 22);
}

export interface Motion {
  pos: number;
  vel: number;
}

/**
 * Satu langkah gerak setelah dilepas: meluncur dengan sisa kecepatan, berhenti di ujung busur,
 * lalu duduk di bingkai terdekat. Di dekat home ia ditarik ke home supaya foto tajamnya kembali.
 */
export function coast(m: Motion, dt: number, n: number, home: number, loop: boolean): Motion {
  let { pos, vel } = m;
  if (Math.abs(vel) > 0.6) {
    pos += vel * dt;
    vel *= Math.exp(-dt / 0.3);
    if (loop) {
      pos = ((pos % n) + n) % n;
    } else if (pos <= 0 || pos >= n - 1) {
      pos = clamp(pos, 0, n - 1);
      vel = 0;
    }
    return { pos, vel };
  }
  const rest = Math.abs(pos - home) < 1.4 ? home : clamp(Math.round(pos), 0, n - 1);
  const next = pos + (rest - pos) * (1 - Math.exp(-dt / 0.09));
  return { pos: Math.abs(rest - next) < 0.004 ? rest : next, vel: 0 };
}
