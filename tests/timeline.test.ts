import assert from "node:assert/strict";
import { test } from "node:test";
import { HALLS, PAINT } from "../src/content/cars.ts";
import {
  HOLD,
  SETTLE,
  activeStop,
  atriumRows,
  bleed,
  buildStops,
  compose,
  cover,
  panelRects,
  phaseOf,
  presence,
  resolve,
  restOf,
  type Dims,
  type Env,
  type Layer,
  type Script,
} from "../src/film/timeline.ts";

const SCRIPT: Script = { stops: buildStops(HALLS), halls: HALLS };
const LAST = SCRIPT.stops.length - 1;

function env(W: number, H: number, portrait: boolean, uiH = H): Env {
  const dims = (tex: string): Dims => {
    if (tex === "atrium") {
      const a = PAINT.atrium;
      return { w: portrait ? a.mw : a.w, h: portrait ? a.mh : a.h, box: [0.3, 0.35, 0.4, 0.3] };
    }
    const meta = PAINT[tex === "outro" ? "outro-b" : tex];
    return portrait ? { w: meta.mw, h: meta.mh, box: meta.mbox } : { w: meta.w, h: meta.h, box: meta.box };
  };
  return { W, H, uiH, inset: 64, portrait, topH: Math.round(uiH * 0.58), dims, weights: [1, 1, 1], rows: atriumRows(portrait) };
}

const SCREENS: [string, Env][] = [
  ["desktop 1440x900", env(1440, 900, false)],
  ["laptop 1280x650", env(1280, 650, false)],
  ["ultrawide 2560x1080", env(2560, 1080, false)],
  ["tablet 768x1024", env(768, 1024, true)],
  ["ponsel 390x844", env(390, 844, true)],
  ["ponsel dengan bilah peramban 390x764", env(390, 764, true, 664)],
  ["ponsel kecil 360x640", env(360, 640, true)],
];

/** Gambar harus menutup kotaknya penuh: tidak boleh ada tepi kosong. */
function covers(layer: Layer, dims: Dims): boolean {
  const halfU = layer.rect.w / (dims.w * layer.cam.scale) / 2;
  const halfV = layer.rect.h / (dims.h * layer.cam.scale) / 2;
  const eps = 1e-6;
  return layer.cam.cu - halfU >= -eps && layer.cam.cu + halfU <= 1 + eps && layer.cam.cv - halfV >= -eps && layer.cam.cv + halfV <= 1 + eps;
}

test("susunan perhentian: atrium, tiga hall dengan tiga mobil, lalu penutup", () => {
  const kinds = SCRIPT.stops.map((s) => s.kind);
  assert.equal(SCRIPT.stops.length, 14);
  assert.deepEqual(kinds, ["hero", "hall", "car", "car", "car", "hall", "car", "car", "car", "hall", "car", "car", "car", "outro"]);
  assert.deepEqual(
    SCRIPT.stops.filter((s) => s.kind === "car").map((s) => s.tex),
    HALLS.flatMap((h) => h.cars),
  );
});

test("tiap perhentian punya masa diam sebelum berpindah", () => {
  assert.deepEqual(phaseOf(3, LAST), { k: 3, t: 0 });
  assert.deepEqual(phaseOf(3 + HOLD, LAST), { k: 3, t: 0 });
  assert.deepEqual(phaseOf(3 + SETTLE + 1e-9, LAST), { k: 4, t: 0 });
  const mid = phaseOf(3 + (HOLD + SETTLE) / 2, LAST);
  assert.equal(mid.k, 3);
  assert.ok(Math.abs(mid.t - 0.5) < 1e-9);
});

test("posisi gulir di luar rentang dijepit ke ujung film", () => {
  assert.deepEqual(phaseOf(-4, LAST), { k: 0, t: 0 });
  assert.deepEqual(phaseOf(99, LAST), { k: LAST, t: 0 });
});

test("teks perhentian tampil penuh saat diam dan tidak pernah tumpang dengan tetangganya", () => {
  for (let k = 0; k <= LAST; k++) assert.equal(presence(restOf(k), k, LAST), 1);
  for (let u = 0; u <= LAST; u += 0.01) {
    let visible = 0;
    for (let k = 0; k <= LAST; k++) {
      const p = presence(u, k, LAST);
      assert.ok(p >= 0 && p <= 1);
      if (p > 0.5) visible++;
    }
    assert.ok(visible <= 1, `dua teks terlihat sekaligus di u=${u.toFixed(2)}`);
  }
});

test("perhentian aktif berganti di tengah perpindahan", () => {
  assert.equal(activeStop(2.1, LAST), 2);
  assert.equal(activeStop(2.75, LAST), 3);
  assert.equal(activeStop(LAST + 5, LAST), LAST);
});

test("resolve menjaga kotak tetap tertutup gambar", () => {
  const dims: Dims = { w: 2000, h: 1000, box: [0, 0, 1, 1] };
  const rect = { x: 0, y: 0, w: 1000, h: 1000 };
  const cam = resolve({ cu: 0, cv: 2, scale: 0.1 }, rect, dims);
  assert.equal(cam.scale, cover(rect, dims));
  assert.equal(cam.cu, 0.25);
  assert.equal(cam.cv, 0.5);
});

for (const [name, e] of SCREENS) {
  test(`${name}: seluruh film tergambar tanpa celah`, () => {
    for (let u = 0; u <= LAST; u += 0.02) {
      const frame = compose(u, e, SCRIPT);
      assert.ok(frame.layers.length > 0, `tidak ada lapisan di u=${u.toFixed(2)}`);
      for (const layer of frame.layers) {
        assert.ok(Number.isFinite(layer.cam.scale) && layer.cam.scale > 0);
        assert.ok(layer.alpha >= 0 && layer.alpha <= 1);
        assert.ok(layer.shade >= 0 && layer.shade <= 1);
        assert.ok(covers(layer, e.dims(layer.tex)), `${layer.tex} tidak menutup kotaknya di u=${u.toFixed(2)}`);
      }
    }
  });

  test(`${name}: tiap perhentian menampilkan gambar yang benar`, () => {
    SCRIPT.stops.forEach((stop, k) => {
      const frame = compose(restOf(k), e, SCRIPT);
      const drawn = frame.layers.map((l) => l.tex);
      if (stop.kind === "hall") {
        assert.deepEqual([...drawn].sort(), [...HALLS[stop.hall].cars].sort());
        assert.equal(frame.panels?.hall, stop.hall);
        assert.equal(frame.panels?.rects.length, 3);
      } else {
        assert.deepEqual(drawn, [stop.tex]);
        assert.equal(frame.panels, null);
      }
    });
  });
}

test("tiga panel hall mengisi lebar layar, dan panel yang disorot melebar", () => {
  const e = env(1440, 900, false);
  const even = panelRects(e);
  assert.ok(Math.abs(even[2].x + even[2].w - e.W) < 1e-6);
  assert.ok(Math.abs(even[0].w - even[1].w) < 1e-6);
  const hovered = panelRects({ ...e, weights: [0.84, 1.32, 0.84] });
  assert.ok(hovered[1].w > even[1].w);
  assert.ok(Math.abs(hovered[2].x + hovered[2].w - e.W) < 1e-6);
});

test("di layar tegak, tiga pita berada di antara header dan batas antarmuka", () => {
  const e = env(390, 764, true, 664);
  const bands = panelRects(e);
  assert.equal(bands[0].y, e.inset);
  assert.ok(Math.abs(bands[2].y + bands[2].h - e.uiH) < 1e-6);
  assert.ok(Math.abs(bands[0].h - bands[2].h) < 1e-6);
});

test("pita teratas diteruskan ke balik header, pita terbawah sampai tepi panggung", () => {
  const e = env(390, 764, true, 664);
  const bands = panelRects(e);
  const dims = e.dims(HALLS[0].cars[0]);
  const cam = resolve({ cu: 0.5, cv: 0.6, scale: cover(bands[0], dims) }, bands[0], dims);
  const top = bleed(e, bands[0], cam, dims, 0);
  assert.equal(top.rect.y, 0);
  assert.ok(Math.abs(top.rect.y + top.rect.h - (bands[0].y + bands[0].h)) < 1e-6);
  const bottom = bleed(e, bands[2], cam, dims, 2);
  assert.ok(Math.abs(bottom.rect.y + bottom.rect.h - e.H) < 1e-6);
  assert.deepEqual(bleed(e, bands[1], cam, dims, 1).rect, bands[1]);
  assert.deepEqual(bleed(env(1440, 900, false), bands[0], cam, dims, 0).rect, bands[0]);
});

test("mobil berganti lewat sapuan, bukan potongan mendadak", () => {
  const e = env(1440, 900, false);
  const frame = compose(2 + (HOLD + SETTLE) / 2, e, SCRIPT);
  assert.equal(frame.layers.length, 2);
  assert.equal(frame.layers[0].tex, SCRIPT.stops[2].tex);
  assert.equal(frame.layers[1].tex, SCRIPT.stops[3].tex);
  const wipe = frame.layers[1].wipe;
  assert.ok(wipe !== null && wipe > 0.3 && wipe < 0.7);
});

test("badan mobil selalu berada di dalam layar pada perhentiannya", () => {
  for (const [name, e] of SCREENS) {
    SCRIPT.stops.forEach((stop, k) => {
      if (stop.kind !== "car") return;
      const [layer] = compose(restOf(k), e, SCRIPT).layers;
      assert.ok(layer.span[0] > -0.02 && layer.span[1] < 1.02, `${stop.tex} terpotong di ${name}: ${layer.span.map((x) => x.toFixed(3))}`);
      assert.ok(layer.span[1] - layer.span[0] > 0.3, `${stop.tex} terlalu kecil di ${name}`);
    });
  }
});
