import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CARS, PAINT } from "../src/content/cars.ts";
import { WINDOW_H, WORLD_W, GLIDE_S, advance, dragSense, landing, loadOrder, pxPerFrame, swingAt, swingReach, turnCam, viewFor, winAt, winFromBox, type SpinMeta } from "../src/studio/view.ts";

const SPIN = JSON.parse(readFileSync(new URL("../src/content/spin.json", import.meta.url), "utf8")) as Record<string, SpinMeta>;
const pub = (path: string) => new URL(`../public${path}`, import.meta.url);

const SCREENS: [string, number, number, number][] = [
  ["laptop", 1440, 756, 400],
  ["laptop pendek", 1280, 650, 371],
  ["layar lebar", 1920, 1080, 392],
  ["pita di ponsel", 390, 296, 0],
  ["pita di ponsel kecil", 360, 274, 0],
  ["pita di tablet", 768, 553, 0],
];

test("data putaran cocok dengan berkasnya", () => {
  for (const [id, spin] of Object.entries(SPIN)) {
    assert.ok(CARS.some((car) => car.id === id), `${id} bukan mobil di katalog`);
    assert.equal(spin.cx.length, spin.n, id);
    assert.ok(spin.home >= 0 && spin.home < spin.n, id);
    assert.ok(spin.arc === undefined || spin.arc === "front", id);
    assert.ok(spin.n >= 24, `${id} terlalu sedikit bingkai untuk putaran yang halus`);
    assert.ok(spin.y0 >= 0 && spin.y0 + WINDOW_H <= PAINT[id].h + 1, `${id}: jendela keluar dari foto hall`);
    assert.ok(spin.top > 0 && spin.bottom < 1 && spin.top < spin.bottom, id);
    assert.ok(existsSync(pub(`/spin/${id}/gerak.webp`)), `${id} medan gerak`);
    assert.ok(spin.field.cols * spin.field.rows >= spin.n - 1, `${id}: lembar medan gerak kurang sel`);
    assert.ok(spin.field.gain.every((g) => g > 0 && g < 0.12), id);
    for (let i = 0; i < spin.n; i++) {
      const name = String(i).padStart(2, "0");
      assert.ok(existsSync(pub(`/spin/${id}/${name}.webp`)), `${id} bingkai ${name}`);
      assert.ok(existsSync(pub(`/spin/${id}/${name}-s.webp`)), `${id} peta cat ${name}`);
    }
  }
});

test("foto hall semua mobil selebar dunia studio", () => {
  for (const car of CARS) assert.equal(PAINT[car.id].w, WORLD_W, car.id);
});

test("semua mobil bisa diputar sampai belakang", () => {
  for (const car of CARS) {
    assert.ok(SPIN[car.id], car.id);
    assert.equal(SPIN[car.id].arc, undefined, car.id);
  }
});

test("geseran selalu membawa sisi mobil yang menghadap kamera ke arah jari", () => {
  // Hall Sport memotret mobil dengan moncong di kiri, dua hall lainnya di kanan, dan putarannya selalu menuju buritan
  for (const car of CARS) {
    assert.equal(dragSense(SPIN[car.id]), car.hall === "sport" ? -1 : 1, car.id);
  }
});

test("pandangan studio tidak pernah keluar dari jendela putaran", () => {
  for (const [id, spin] of Object.entries(SPIN)) {
    for (const [name, W, H, left] of SCREENS) {
      for (let i = 0; i < spin.n; i++) {
        const view = viewFor(W, H, winAt(spin, i), left);
        const halfW = W / (2 * view.scale);
        const halfH = H / (2 * view.scale);
        assert.ok(view.cx - halfW >= -0.5 && view.cx + halfW <= WORLD_W + 0.5, `${id} ${name} bingkai ${i}: keluar ke samping`);
        assert.ok(view.cy - halfH >= spin.y0 - 0.5 && view.cy + halfH <= spin.y0 + WINDOW_H + 0.5, `${id} ${name} bingkai ${i}: keluar ke atas atau bawah`);
      }
    }
  }
});

test("badan mobil tetap utuh di layar pada setiap sudut putaran", () => {
  for (const [id, spin] of Object.entries(SPIN)) {
    for (const [name, W, H, left] of SCREENS) {
      for (let i = 0; i < spin.n; i++) {
        const win = winAt(spin, i);
        const view = viewFor(W, H, win, left);
        // half adalah lebar terlebar sepanjang putaran, jadi di sudut yang ramping rentangnya boleh sedikit lewat tepi
        assert.ok(view.span[0] >= -0.02 && view.span[1] <= 1.02, `${id} ${name} bingkai ${i}: ${view.span.map((v) => v.toFixed(3))}`);
        const top = (win.y0 + win.top * WINDOW_H - view.cy) * view.scale + H / 2;
        const bottom = (win.y0 + win.bottom * WINDOW_H - view.cy) * view.scale + H / 2;
        assert.ok(top >= 0 && bottom <= H, `${id} ${name} bingkai ${i}: atap atau roda terpotong`);
      }
    }
  }
});

test("mobil tanpa putaran tetap dibingkai utuh dari kotaknya di foto hall", () => {
  for (const car of CARS) {
    const meta = PAINT[car.id];
    const win = winFromBox(meta.box, meta.h);
    assert.ok(win.y0 >= 0 && win.y0 + WINDOW_H <= meta.h + 1, car.id);
    assert.ok(win.top > 0.1 && win.bottom < 0.95, `${car.id}: ${win.top.toFixed(2)}..${win.bottom.toFixed(2)}`);
    for (const [name, W, H, left] of SCREENS) {
      const view = viewFor(W, H, win, left);
      assert.ok(view.span[0] >= -0.001 && view.span[1] <= 1.001, `${car.id} ${name}`);
    }
  }
});

test("urutan muat merambat dari home, jadi yang sudah termuat selalu bersambung", () => {
  for (const [n, home] of [
    [48, 0],
    [44, 30],
    [24, 23],
    [5, 2],
  ]) {
    const order = loadOrder(n, home);
    assert.equal(order[0], home);
    assert.equal(new Set(order).size, n);
    const have = new Set([home]);
    for (const i of order.slice(1)) {
      assert.ok(have.has(i - 1) || have.has(i + 1), `n=${n} home=${home}: bingkai ${i} terputus`);
      have.add(i);
    }
  }
});

test("gerak menunggu bingkai yang belum siap dan tidak pernah meloncatinya", () => {
  const has = (i: number) => i >= 3 && i <= 6;
  assert.equal(advance(4.2, 5.7, has), 5.7);
  assert.equal(advance(4.2, 9, has), 6);
  assert.equal(advance(6, 9, has), 6);
  assert.equal(advance(4.2, 0, has), 3);
  assert.equal(advance(3, 0, has), 3);
  assert.equal(advance(5, 4.5, has), 4.5);
});

test("satu sapuan jari menghabiskan kira-kira seluruh busur di ponsel", () => {
  assert.ok(pxPerFrame(390, 48) * 47 < 390);
  assert.ok(pxPerFrame(1440, 48) <= 22);
  assert.ok(pxPerFrame(320, 90) >= 7);
});

test("setelah dilepas, mobil duduk di bingkai utuh dan berhenti di ujung busur", () => {
  assert.equal(landing(20, 30, 48, 0), Math.round(20 + 30 * GLIDE_S));
  assert.equal(landing(44, 60, 48, 0), 47);
  assert.equal(landing(3, -40, 48, 0), 0);
  assert.equal(landing(31.2, 0, 44, 30), 30, "di dekat sudut awal kembali ke foto hall");
  assert.equal(landing(33.4, 0, 44, 30), 33);
});

test("ayunan petunjuk berangkat dan kembali ke sudut awal tanpa hentakan", () => {
  for (const [id, spin] of Object.entries(SPIN)) {
    assert.ok(Math.abs(swingReach(spin)) >= 4, id);
    assert.equal(swingAt(spin, 0), spin.home);
    assert.ok(Math.abs(swingAt(spin, 1) - spin.home) < 1e-9);
    let last = spin.home;
    for (let f = 1; f <= 156; f++) {
      const at = swingAt(spin, f / 156);
      assert.ok(at >= 0 && at <= spin.n - 1, id);
      assert.ok(Math.abs(at - last) < 0.15, `${id}: loncat ${Math.abs(at - last)} bingkai dalam satu langkah layar`);
      last = at;
    }
  }
});

test("kamera film: sama dengan foto hall di sudut awal, dan bodi tetap utuh setelah diputar", () => {
  // lebar bidang gambar, lebar foto yang terlihat, dan panel teks di kirinya
  for (const [name, W, seen, left] of [
    ["laptop", 1440, WORLD_W, 472],
    ["laptop kecil", 1280, WORLD_W, 491],
    ["layar lebar", 1920, WORLD_W, 480],
    ["ponsel", 390, 1344, 0],
    ["ponsel kecil", 320, 1344, 0],
    ["tablet tegak", 768, 1344, 0],
  ] as [string, number, number, number][]) {
    for (const [id, spin] of Object.entries(SPIN)) {
      const meta = PAINT[id];
      const base = { cx: seen === WORLD_W ? WORLD_W / 2 : (meta.box[0] + meta.box[2] / 2) * WORLD_W, cy: (meta.box[1] + meta.box[3] / 2) * meta.h, scale: W / seen };
      const start = turnCam(base, W, spin, spin.home, left);
      assert.ok(Math.abs(start.scale - base.scale) < 1e-9 && Math.abs(start.cy - base.cy) < 1e-6, `${id} ${name}: kamera bergeser di sudut awal`);
      let last = start;
      for (let p = 0; p <= spin.n - 1; p += 0.25) {
        const cam = turnCam(base, W, spin, p, left);
        const half = W / 2 / cam.scale;
        const spare = left > 0 ? 0.21 * WORLD_W : 0.5;
        assert.ok(cam.cx - half >= -spare && cam.cx + half <= WORLD_W + 0.5, `${id} ${name} ${p}: keluar dari foto`);
        if (p > 0) assert.ok(Math.abs(cam.scale / last.scale - 1) < 0.03 || p <= 0.25, `${id} ${name} ${p}: kamera meloncat`);
        last = cam;
        if (Math.abs(p - spin.home) < 10) continue;
        const win = winAt(spin, p);
        const x0 = (win.cx - win.half) * WORLD_W - (cam.cx - half) - left / cam.scale;
        const x1 = cam.cx + half - (win.cx + win.half) * WORLD_W;
        // half adalah lebar tampak samping, yang terlebar; dari depan dan serong belakang mobil lebih ramping, jadi masih ada sisa ruang
        const slim = p < spin.home || p > spin.n * 0.85 ? 0.07 : 0.05;
        assert.ok(Math.min(x0, x1) > -slim * WORLD_W, `${id} ${name} ${p}: mobil terpotong ${x0.toFixed(0)} ${x1.toFixed(0)}`);
      }
    }
  }
});
