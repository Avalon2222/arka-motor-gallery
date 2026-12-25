import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CARS, PAINT } from "../src/content/cars.ts";
import { WINDOW_H, WORLD_W, coast, loadOrder, nearestReady, pxPerFrame, viewFor, winAt, winFromBox, type SpinMeta } from "../src/studio/view.ts";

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

test("urutan muat: home dulu, semua bingkai tepat sekali, sekitar home rapat sebelum sisanya", () => {
  for (const [n, home] of [
    [48, 0],
    [44, 30],
    [48, 23],
    [5, 2],
  ]) {
    const order = loadOrder(n, home);
    assert.equal(order[0], home);
    assert.equal(order.length, n);
    assert.equal(new Set(order).size, n);
    const firstQuarter = order.slice(0, Math.min(n, 26));
    for (let d = 1; d <= 7; d++) {
      if (home + d < n) assert.ok(firstQuarter.includes(home + d), `n=${n} home=${home}: bingkai ${home + d} terlambat`);
    }
  }
});

test("bingkai yang belum termuat diganti tetangganya yang terdekat", () => {
  const ready = [true, false, false, false, true, false, false, false, true];
  assert.equal(nearestReady(ready, 4), 4);
  assert.equal(nearestReady(ready, 5), 4);
  assert.equal(nearestReady(ready, 7), 8);
  assert.equal(nearestReady([false, false], 1), -1);
});

test("satu sapuan jari menghabiskan kira-kira seluruh busur di ponsel", () => {
  assert.ok(pxPerFrame(390, 48) * 47 < 390);
  assert.ok(pxPerFrame(1440, 48) <= 22);
  assert.ok(pxPerFrame(320, 90) >= 7);
});

test("setelah dilepas, putaran meluncur lalu duduk di bingkai bulat dan berhenti di ujung busur", () => {
  let m = { pos: 20, vel: 30 };
  for (let i = 0; i < 600; i++) m = coast(m, 1 / 60, 48, 0, false);
  assert.equal(m.vel, 0);
  assert.ok(Number.isInteger(m.pos) && m.pos > 20 && m.pos <= 47, String(m.pos));

  m = { pos: 44, vel: 60 };
  for (let i = 0; i < 600; i++) m = coast(m, 1 / 60, 48, 0, false);
  assert.equal(m.pos, 47);

  m = { pos: 3, vel: -40 };
  for (let i = 0; i < 600; i++) m = coast(m, 1 / 60, 48, 0, false);
  assert.equal(m.pos, 0);
});

test("dilepas di dekat sudut awal, mobil kembali ke foto hall yang tajam", () => {
  let m = { pos: 31.2, vel: 0 };
  for (let i = 0; i < 300; i++) m = coast(m, 1 / 60, 44, 30, false);
  assert.equal(m.pos, 30);
  m = { pos: 33.4, vel: 0 };
  for (let i = 0; i < 300; i++) m = coast(m, 1 / 60, 44, 30, false);
  assert.equal(m.pos, 33);
});
