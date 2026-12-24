import assert from "node:assert/strict";
import { test } from "node:test";
import { paintsOf } from "../src/content/cars.ts";
import { MAX_COMPARE, addVisitCar, getState, openStudio, setCompare, setFinancePlan, setPaint, setVisitCars, subscribe, toggleCompare } from "../src/lib/store.ts";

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

test("studio hanya terbuka untuk mobil yang ada", () => {
  openStudio("becak");
  assert.equal(getState().studio, null);
  openStudio("mercedes-amg-g-63");
  assert.equal(getState().studio, "mercedes-amg-g-63");
  openStudio(null);
  assert.equal(getState().studio, null);
});

test("kunjungan memuat paling banyak tiga mobil tanpa kembar", () => {
  setVisitCars([]);
  for (const id of ["ferrari-296-gtb", "ferrari-296-gtb", "mclaren-750s", "range-rover-sv", "cadillac-escalade-v"]) addVisitCar(id);
  const { visitCars } = getState();
  assert.equal(visitCars.length, 3);
  assert.equal(new Set(visitCars).size, 3);
});

test("uang muka dan tenor simulasi dijaga di rentang yang tersedia", () => {
  setFinancePlan(40, 36);
  assert.deepEqual([getState().financeDp, getState().financeTenor], [40, 36]);
  setFinancePlan(5, 36);
  assert.equal(getState().financeDp, 20);
  setFinancePlan(95, 36);
  assert.equal(getState().financeDp, 70);
  setFinancePlan(33, 36);
  assert.equal(getState().financeDp, 35, "dibulatkan ke kelipatan lima seperti penggesernya");
  setFinancePlan(30, 7);
  assert.equal(getState().financeTenor, 36, "tenor di luar pilihan diabaikan");
  setFinancePlan(30, 48);
});
