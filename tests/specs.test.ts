import assert from "node:assert/strict";
import { test } from "node:test";
import { CARS, HALLS, carById, type Car } from "../src/content/cars.ts";
import { COPY } from "../src/content/copy.ts";
import { fmtNum, fmtPrice, fmtRupiah, fmtShort } from "../src/lib/format.ts";
import { compareRows, figureText, headline, teaser } from "../src/lib/specs.ts";

const car = (id: string): Car => {
  const found = carById(id);
  assert.ok(found);
  return found;
};
const trio = (hall: number) => HALLS[hall].cars.map(car);
const row = (cars: Car[], key: string, lang: "id" | "en" = "id") => {
  const found = compareRows(cars, COPY[lang], lang).find((r) => r.key === key);
  assert.ok(found, `baris ${key} tidak ada`);
  return found;
};

test("angka ditulis dengan gaya Indonesia dan Inggris", () => {
  assert.equal(fmtNum(1015, "id"), "1.015");
  assert.equal(fmtNum(1015, "en"), "1,015");
  assert.equal(fmtNum(2.9, "id", 1), "2,9");
  assert.equal(fmtNum(2.9, "en", 1), "2.9");
});

test("harga dalam miliar memakai desimal seperlunya", () => {
  assert.equal(fmtPrice(12.5, "id"), "Rp 12,5 miliar");
  assert.equal(fmtPrice(2.39, "id"), "Rp 2,39 miliar");
  assert.equal(fmtPrice(24.9, "en"), "IDR 24.9 billion");
  assert.equal(fmtPrice(9, "id"), "Rp 9 miliar");
});

test("rupiah penuh dibulatkan ke ribuan, rupiah ringkas memilih satuannya", () => {
  assert.equal(fmtRupiah(223_125_400, "id"), "Rp 223.125.000");
  assert.equal(fmtRupiah(223_125_400, "en"), "IDR 223,125,000");
  assert.equal(fmtShort(8_750_000_000, "id"), "Rp 8,75 miliar");
  assert.equal(fmtShort(185_400_000, "id"), "Rp 185,4 juta");
  assert.equal(fmtShort(185_400_000, "en"), "IDR 185.4 million");
});

test("tiap mobil menampilkan empat angka utama sesuai hall-nya", () => {
  const keys: Record<string, string[]> = {
    sport: ["power", "zero", "vmax", "torque"],
    jelajah: ["power", "torque", "wading", "clearance"],
    keluarga: ["power", "torque", "seats", "length"],
  };
  for (const item of CARS) {
    const figs = headline(item, COPY.id);
    assert.deepEqual(
      figs.map((f) => f.key),
      keys[item.hall],
    );
    for (const fig of figs) {
      assert.ok(fig.label.length > 0 && fig.short.length > 0);
      assert.ok(figureText(fig, "id").length > 0);
    }
  }
});

test("angka utama Ferrari 296 GTB tampil sesuai data pabrikan", () => {
  const figs = headline(car("ferrari-296-gtb"), COPY.id).map((f) => figureText(f, "id"));
  assert.deepEqual(figs, ["830 cv", "2,9 dtk", ">330 km/h", "740 Nm"]);
  assert.equal(teaser(car("lamborghini-revuelto"), COPY.en, "en"), "1,015 CV · 2.5 s");
});

test("angka yang tidak dirilis pabrikan tidak dikarang", () => {
  const wrangler = car("jeep-wrangler-rubicon");
  assert.equal(wrangler.zero100, null);
  assert.equal(row([wrangler, car("mercedes-amg-g-63")], "zero").cells[0], COPY.id.car.notPublished);
  assert.deepEqual(row([wrangler, car("mercedes-amg-g-63")], "zero").best, []);
});

test("angka perkiraan diberi tanda, kecepatan terbatas diberi keterangan", () => {
  const escalade = car("cadillac-escalade-v");
  assert.ok(escalade.zeroApprox);
  assert.ok(row([escalade], "zero").cells[0].startsWith("±"));
  assert.ok(row([escalade], "vmax").cells[0].includes(COPY.id.car.limited));
  assert.ok(row([car("ferrari-296-gtb")], "vmax").cells[0].startsWith("> "));
});

test("tabel banding menandai angka terbaik di tiap baris", () => {
  const sport = trio(0);
  assert.deepEqual(row(sport, "power").best, [1]);
  assert.deepEqual(row(sport, "zero").best, [1]);
  assert.deepEqual(row(sport, "vmax").best, [1]);
  assert.deepEqual(row(sport, "torque").best, [2]);
  const terrain = trio(1);
  assert.deepEqual(row(terrain, "power").best, [0]);
});

test("nilai yang sama persis tidak diberi tanda terbaik", () => {
  assert.deepEqual(row(trio(0), "seats").best, []);
  assert.deepEqual(row([car("ferrari-296-gtb")], "power").best, []);
});

test("harga tidak dinilai lebih baik atau lebih buruk", () => {
  assert.deepEqual(row(trio(2), "price").best, []);
});

test("tabel banding punya baris yang sama di kedua bahasa", () => {
  const id = compareRows(trio(1), COPY.id, "id");
  const en = compareRows(trio(1), COPY.en, "en");
  assert.deepEqual(
    id.map((r) => r.key),
    en.map((r) => r.key),
  );
  for (const r of [...id, ...en]) {
    assert.equal(r.cells.length, 3);
    assert.ok(r.label.length > 0);
    for (const cell of r.cells) assert.ok(cell.length > 0);
  }
});
