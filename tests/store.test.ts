import assert from "node:assert/strict";
import { test } from "node:test";
import { paintsOf } from "../src/content/cars.ts";
import { MAX_COMPARE, addVisitCar, getState, openDossier, setCompare, setPaint, setVisitCars, subscribe, toggleCompare } from "../src/lib/store.ts";

test("tiap mobil mulai dengan warna pertamanya", () => {
  const { paint } = getState();
  assert.equal(paint["ferrari-296-gtb"], paintsOf("ferrari-296-gtb")[0].slug);
  assert.equal(Object.keys(paint).length, 9);
});

test("ganti warna hanya menerima warna milik mobil itu", () => {
  let calls = 0;
  const off = subscribe(() => calls++);
  setPaint("ferrari-296-gtb", "blu-corsa");
  assert.equal(getState().paint["ferrari-296-gtb"], "blu-corsa");
  setPaint("ferrari-296-gtb", "viola-pasifae");
  setPaint("ferrari-296-gtb", "blu-corsa");
  assert.equal(getState().paint["ferrari-296-gtb"], "blu-corsa");
  assert.equal(calls, 1);
  off();
});

test("daftar banding berhenti di tiga mobil", () => {
  setCompare([]);
  assert.ok(toggleCompare("ferrari-296-gtb"));
  assert.ok(toggleCompare("mclaren-750s"));
  assert.ok(toggleCompare("range-rover-sv"));
  assert.equal(toggleCompare("cadillac-escalade-v"), false);
  assert.equal(getState().compare.length, MAX_COMPARE);
  assert.ok(toggleCompare("mclaren-750s"));
  assert.deepEqual(getState().compare, ["ferrari-296-gtb", "range-rover-sv"]);
});

test("daftar banding dari tautan disaring dulu", () => {
  setCompare(["palsu", "mclaren-750s", "mclaren-750s", "toyota-land-cruiser-300", "range-rover-sv", "ferrari-296-gtb"]);
  assert.deepEqual(getState().compare, ["mclaren-750s", "toyota-land-cruiser-300", "range-rover-sv"]);
});

test("dossier hanya terbuka untuk mobil yang ada", () => {
  openDossier("becak");
  assert.equal(getState().dossier, null);
  openDossier("mercedes-amg-g-63");
  assert.equal(getState().dossier, "mercedes-amg-g-63");
  openDossier(null);
  assert.equal(getState().dossier, null);
});

test("kunjungan memuat paling banyak tiga mobil tanpa kembar", () => {
  setVisitCars([]);
  for (const id of ["ferrari-296-gtb", "ferrari-296-gtb", "mclaren-750s", "range-rover-sv", "cadillac-escalade-v"]) addVisitCar(id);
  const { visitCars } = getState();
  assert.equal(visitCars.length, 3);
  assert.equal(new Set(visitCars).size, 3);
});
