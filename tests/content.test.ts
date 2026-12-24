import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { test } from "node:test";
import { CARS, HALLS, PAINT, carById, chipHex, hallOf, paintBySlug, paintsOf, stillUrl } from "../src/content/cars.ts";
import { COPY } from "../src/content/copy.ts";
import { site } from "../src/content/site.ts";

const pub = (path: string) => new URL(`../public${path}`, import.meta.url);

test("sembilan mobil, tiga hall, tiga mobil per hall", () => {
  assert.equal(CARS.length, 9);
  assert.equal(HALLS.length, 3);
  assert.equal(new Set(CARS.map((c) => c.id)).size, 9);
  for (const hall of HALLS) {
    assert.equal(hall.cars.length, 3);
    for (const id of hall.cars) {
      const car = carById(id);
      assert.ok(car, `mobil ${id} tidak ada`);
      assert.equal(car.hall, hall.id);
      assert.equal(hallOf(car), hall);
    }
  }
});

test("tiap mobil punya enam warna cat dengan nama unik", () => {
  let total = 0;
  for (const car of CARS) {
    const paints = paintsOf(car.id);
    assert.equal(paints.length, 6, car.id);
    assert.equal(new Set(paints.map((p) => p.slug)).size, 6);
    assert.equal(new Set(paints.map((p) => p.name)).size, 6);
    assert.equal(paints.filter((p) => p.source).length, 1, `${car.id} harus punya tepat satu warna asli render`);
    for (const paint of paints) {
      assert.match(paint.slug, /^[a-z0-9-]+$/);
      assert.match(chipHex(paint), /^#[0-9a-f]{6}$/);
      assert.equal(paint.hex === null, paint.source);
      assert.ok(paint.lift >= 0 && paint.neutral >= 0 && paint.neutral <= 1 && paint.gloss > 0);
    }
    total += paints.length;
  }
  assert.equal(total, 54);
});

test("warna yang tidak dikenal jatuh ke warna pertama", () => {
  const first = paintsOf("ferrari-296-gtb")[0];
  assert.equal(paintBySlug("ferrari-296-gtb", "ungu-janda"), first);
  assert.equal(paintBySlug("ferrari-296-gtb", null), first);
  assert.equal(paintBySlug("ferrari-296-gtb", "blu-corsa").name, "Blu Corsa");
});

test("semua gambar yang dirujuk memang ada", () => {
  for (const car of CARS) {
    for (const suffix of ["", "-s", "-d", "-m", "-m-s", "-m-d"]) {
      const file = pub(`/cars/${car.id}${suffix}.webp`);
      assert.ok(existsSync(file), `${file.pathname} hilang`);
      assert.ok(statSync(file).size > 500);
    }
    for (const paint of paintsOf(car.id)) {
      assert.ok(existsSync(pub(stillUrl("", car.id, paint.slug))), `foto ${car.id} ${paint.slug} hilang`);
      assert.ok(existsSync(pub(stillUrl("", car.id, paint.slug, true))), `foto kecil ${car.id} ${paint.slug} hilang`);
    }
  }
  for (const name of ["atrium", "atrium-d", "atrium-m", "atrium-m-d"]) assert.ok(existsSync(pub(`/film/${name}.webp`)), name);
  for (const suffix of ["", "-s", "-d", "-m", "-m-s", "-m-d"]) assert.ok(existsSync(pub(`/cars/outro-b${suffix}.webp`)));
  assert.ok(existsSync(pub("/og.jpg")));
  assert.ok(existsSync(pub("/icon.svg")));
});

test("ukuran gambar dan kotak mobil tercatat untuk tiap tekstur", () => {
  for (const id of [...CARS.map((c) => c.id), "outro-b"]) {
    const meta = PAINT[id];
    assert.ok(meta.w > 0 && meta.h > 0 && meta.mw > 0 && meta.mh > 0, id);
    for (const box of [meta.box, meta.mbox]) {
      assert.ok(box[0] >= 0 && box[1] >= 0 && box[0] + box[2] <= 1.0001 && box[1] + box[3] <= 1.0001, `${id} kotak di luar gambar`);
      assert.ok(box[2] > 0.2 && box[3] > 0.1);
    }
    assert.ok(meta.a > 0 && meta.a < 1 && meta.k > 0);
  }
});

test("angka spesifikasi masuk akal", () => {
  for (const car of CARS) {
    assert.ok(car.power >= 200 && car.power <= 1100, car.id);
    assert.ok(car.torque >= 300 && car.torque <= 1000, car.id);
    assert.ok(car.vmax >= 150 && car.vmax <= 360, car.id);
    assert.ok(car.zero100 === null || (car.zero100 >= 2 && car.zero100 <= 10), car.id);
    assert.ok(car.length > 4300 && car.length < 5600 && car.width > 1800 && car.width < 2200 && car.height > 1100 && car.height < 2100, car.id);
    assert.ok(car.wheelbase > 2500 && car.wheelbase < 3300, car.id);
    assert.ok(car.seatsMax >= 2 && car.seatsMax <= 8);
    assert.ok(car.price > 1 && car.price < 30);
    assert.ok(car.facts.length >= 2 && car.features.length >= 3, car.id);
    if (car.hall === "jelajah") assert.ok((car.wading ?? 0) >= 500 && (car.clearance ?? 0) >= 200, car.id);
  }
});

test("mobil sport berkursi dua, mobil keluarga minimal lima kursi", () => {
  for (const car of CARS) {
    if (car.hall === "sport") assert.equal(car.seatsMax, 2);
    if (car.hall === "keluarga") assert.ok(car.seatsMax >= 5);
  }
});

function walk(value: unknown, path: string, visit: (text: string, path: string) => void): void {
  if (typeof value === "string") visit(value, path);
  else if (Array.isArray(value)) value.forEach((item, i) => walk(item, `${path}[${i}]`, visit));
  else if (value && typeof value === "object") for (const [key, item] of Object.entries(value)) walk(item, `${path}.${key}`, visit);
}

function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
  return typeof value;
}

test("teks Indonesia dan Inggris punya susunan yang sama persis", () => {
  assert.deepEqual(shape(COPY.id), shape(COPY.en));
});

test("tidak ada teks kosong di kedua bahasa", () => {
  walk(COPY, "copy", (text, path) => assert.ok(text.trim().length > 0, `${path} kosong`));
  for (const car of CARS) {
    walk(car, car.id, (text, path) => assert.ok(text.trim().length > 0, `${path} kosong`));
    for (const field of [car.origin, car.tagline, car.story, car.engine, car.gearbox, car.drive, car.seats]) {
      assert.ok(field.id.length > 0 && field.en.length > 0);
    }
  }
  for (const hall of HALLS) for (const field of [hall.name, hall.line, hall.time, hall.material]) assert.ok(field.id && field.en);
});

test("teks tidak memakai tanda pisah panjang", () => {
  const check = (text: string, path: string) => assert.ok(!/[—]/.test(text), `${path}: ${text}`);
  walk(COPY, "copy", check);
  walk(CARS, "cars", check);
  walk(HALLS, "halls", check);
});

test("situs ini menyatakan dirinya sebagai konsep", () => {
  assert.equal(site.official, false);
  assert.match(COPY.id.footer.note, /situs konsep/);
  assert.match(COPY.en.footer.note, /concept site/);
  assert.match(COPY.id.footer.note, /render ilustrasi/);
});
