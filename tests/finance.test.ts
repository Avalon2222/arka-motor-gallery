import assert from "node:assert/strict";
import { test } from "node:test";
import { CARS } from "../src/content/cars.ts";
import { DP_MAX, DP_MIN, FLAT_RATE, TENORS, simulate } from "../src/lib/finance.ts";

test("contoh hitung: Rp 12,5 miliar, uang muka 30%, 4 tahun", () => {
  const plan = simulate(12_500_000_000, 30, 48);
  assert.equal(plan.dp, 3_750_000_000);
  assert.equal(plan.principal, 8_750_000_000);
  assert.equal(plan.rate, 5.6);
  assert.equal(plan.interest, 1_960_000_000);
  assert.equal(plan.monthly, 223_125_000);
  assert.equal(plan.total, 3_750_000_000 + 223_125_000 * 48);
});

test("uang muka dijepit di antara batas bawah dan batas atas", () => {
  assert.equal(simulate(1e9, 5, 12).dpPercent, DP_MIN);
  assert.equal(simulate(1e9, 95, 12).dpPercent, DP_MAX);
});

test("uang muka lebih besar berarti cicilan lebih ringan", () => {
  for (const tenor of TENORS) {
    let last = Infinity;
    for (let dp = DP_MIN; dp <= DP_MAX; dp += 5) {
      const { monthly } = simulate(9_600_000_000, dp, tenor);
      assert.ok(monthly < last);
      last = monthly;
    }
  }
});

test("tenor lebih panjang: cicilan turun, total bunga naik", () => {
  const plans = TENORS.map((tenor) => simulate(5_400_000_000, 30, tenor));
  for (let i = 1; i < plans.length; i++) {
    assert.ok(plans[i].monthly < plans[i - 1].monthly);
    assert.ok(plans[i].interest > plans[i - 1].interest);
  }
});

test("total yang dibayar selalu konsisten untuk semua mobil dan tenor", () => {
  for (const car of CARS) {
    for (const tenor of TENORS) {
      const plan = simulate(car.price * 1e9, 30, tenor);
      assert.equal(plan.dp + plan.principal, plan.price);
      assert.equal(plan.total, plan.dp + plan.monthly * tenor);
      assert.ok(Math.abs(plan.total - (plan.price + plan.interest)) <= tenor);
      assert.equal(plan.rate, FLAT_RATE[tenor]);
    }
  }
});
