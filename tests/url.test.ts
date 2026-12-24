import assert from "node:assert/strict";
import { test } from "node:test";
import { CARS, paintsOf } from "../src/content/cars.ts";
import { buildDeep, parseDeep } from "../src/lib/url.ts";

test("tautan mobil dan warna terbaca", () => {
  assert.deepEqual(parseDeep("?mobil=ferrari-296-gtb&warna=blu-corsa"), { car: "ferrari-296-gtb", paint: "blu-corsa", compare: [] });
});

test("parameter berbahasa Inggris juga diterima", () => {
  assert.deepEqual(parseDeep("?car=range-rover-sv&paint=belgravia-green"), { car: "range-rover-sv", paint: "belgravia-green", compare: [] });
});

test("mobil atau warna yang tidak dikenal diabaikan", () => {
  assert.deepEqual(parseDeep("?mobil=becak&warna=merah"), { car: null, paint: null, compare: [] });
  assert.deepEqual(parseDeep("?mobil=mclaren-750s&warna=blu-corsa"), { car: "mclaren-750s", paint: null, compare: [] });
  assert.deepEqual(parseDeep("?warna=blu-corsa"), { car: null, paint: null, compare: [] });
});

test("daftar banding: paling banyak tiga, tanpa kembar, tanpa id asing", () => {
  const { compare } = parseDeep("?bandingkan=ferrari-296-gtb,ferrari-296-gtb,palsu,mclaren-750s, range-rover-sv ,cadillac-escalade-v");
  assert.deepEqual(compare, ["ferrari-296-gtb", "mclaren-750s", "range-rover-sv"]);
});

test("isi skrip di alamat tidak pernah lolos sebagai nilai", () => {
  const deep = parseDeep("?mobil=%3Cscript%3Ealert(1)%3C/script%3E&bandingkan=%22%3E%3Cimg%20src=x%3E");
  assert.deepEqual(deep, { car: null, paint: null, compare: [] });
});

test("tautan yang dibuat bisa dibaca kembali untuk semua mobil dan warna", () => {
  for (const car of CARS) {
    for (const paint of paintsOf(car.id)) {
      const link = buildDeep({ car: car.id, paint: paint.slug });
      assert.deepEqual(parseDeep(link), { car: car.id, paint: paint.slug, compare: [] });
    }
  }
});

test("tautan banding memakai koma biasa supaya enak dibaca", () => {
  const link = buildDeep({ compare: ["lamborghini-revuelto", "land-rover-defender-110"] });
  assert.equal(link, "?bandingkan=lamborghini-revuelto,land-rover-defender-110");
  assert.deepEqual(parseDeep(link).compare, ["lamborghini-revuelto", "land-rover-defender-110"]);
});

test("tanpa pilihan, alamat tetap bersih", () => {
  assert.equal(buildDeep({}), "");
  assert.equal(buildDeep({ car: null, paint: "blu-corsa", compare: [] }), "");
});
