import assert from "node:assert/strict";
import { test } from "node:test";
import { HALLS, PAINT } from "../src/content/cars.ts";
import {
  HOLD,
  SETTLE,
  activeStop,
  buildStops,
  compose,
  cover,
  frontRow,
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
  return { W, H, uiH, inset: 64, portrait, topH: Math.round(uiH * 0.58), dims, row: frontRow(portrait) };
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

test("susunan perhentian: atrium, sembilan mobil hall demi hall, lalu penutup", () => {
  const kinds = SCRIPT.stops.map((s) => s.kind);
  assert.equal(SCRIPT.stops.length, 11);
  assert.deepEqual(kinds, ["hero", ...Array(9).fill("car"), "outro"]);
  assert.deepEqual(
    SCRIPT.stops.filter((s) => s.kind === "car").map((s) => s.tex),
    HALLS.flatMap((h) => h.cars),
  );
  assert.deepEqual(
    SCRIPT.stops.filter((s) => s.kind === "car").map((s) => `${s.hall}-${s.slot}`),
    ["0-0", "0-1", "0-2", "1-0", "1-1", "1-2", "2-0", "2-1", "2-2"],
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
      assert.deepEqual(
        frame.layers.map((l) => l.tex),
        [stop.tex],
      );
    });
  });

  test(`${name}: kamera hanya maju sekali, sesudah itu tiap mobil diam di bingkainya`, () => {
    // pembuka: skala atrium naik terus sampai mobil pertama mengambil alih
    let before = 0;
    for (let u = 0; u < SETTLE; u += 0.02) {
      const atrium = compose(u, e, SCRIPT).layers[0];
      assert.equal(atrium.tex, "atrium");
      assert.ok(atrium.cam.scale >= before - 1e-9, `atrium mundur di u=${u.toFixed(2)}`);
      before = atrium.cam.scale;
    }
    assert.ok(before > compose(0, e, SCRIPT).layers[0].cam.scale * 1.15);
    // sesudahnya: kamera tiap mobil sama persis di mana pun ia terlihat
    const rest = new Map<string, Layer>();
    SCRIPT.stops.forEach((stop, k) => {
      if (stop.kind !== "hero") rest.set(stop.tex, compose(restOf(k), e, SCRIPT).layers[0]);
    });
    for (let u = SETTLE; u <= LAST; u += 0.02) {
      for (const layer of compose(u, e, SCRIPT).layers) {
        const still = rest.get(layer.tex);
        if (!still) continue;
        assert.deepEqual(layer.cam, still.cam, `${layer.tex} bergerak di u=${u.toFixed(2)}`);
        assert.deepEqual(layer.rect, still.rect);
      }
    }
  });
}

test("pembuka larut ke mobil pertama, tanpa sapuan", () => {
  const e = env(1440, 900, false);
  const frame = compose((HOLD + SETTLE) / 2 + 0.15, e, SCRIPT);
  assert.deepEqual(
    frame.layers.map((l) => l.tex),
    ["atrium", SCRIPT.stops[1].tex],
  );
  assert.equal(frame.layers[1].wipe, null);
  assert.ok(frame.layers[1].alpha > 0 && frame.layers[1].alpha < 1);
  // di layar tegak foto mobil hanya menutup bagian atas, jadi atrium di bawahnya digelapkan
  const tall = compose(SETTLE - 0.001, env(390, 844, true), SCRIPT);
  assert.ok(tall.layers[0].shade > 0.99);
  assert.ok(tall.layers[1].alpha > 0.99);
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

test("di dalam hall sapuan selebar badan mobil, saat pindah hall selebar layar", () => {
  const e = env(1440, 900, false);
  SCRIPT.stops.forEach((stop, k) => {
    const next = SCRIPT.stops[k + 1];
    if (stop.kind !== "car" || next?.kind !== "car") return;
    const incoming = compose(k + (HOLD + SETTLE) / 2, e, SCRIPT).layers[1];
    if (stop.hall === next.hall) {
      assert.ok(incoming.span[0] > 0.05 && incoming.span[1] <= 1.02, `${next.tex}: ${incoming.span}`);
    } else {
      assert.deepEqual(incoming.span, [0, 1]);
    }
  });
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
