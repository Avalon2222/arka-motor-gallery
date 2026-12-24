import assert from "node:assert/strict";
import { test } from "node:test";
import { planFor } from "../src/lib/nav.ts";

const END = 11000;

test("tanpa film yang berjalan, navigasi cukup menggulir", () => {
  assert.deepEqual(planFor(15000, 0, null), { kind: "glide" });
});

test("dari bawah film ke puncak halaman tidak memutar ulang film", () => {
  assert.deepEqual(planFor(18000, 0, END), { kind: "rise", via: END });
  assert.deepEqual(planFor(END, 0, END), { kind: "rise", via: END });
});

test("dari dalam film ke bagian di bawahnya hanya menempuh sisa satu layar", () => {
  assert.deepEqual(planFor(0, 11700, END), { kind: "dive", via: END });
  assert.deepEqual(planFor(4200, 15100, END), { kind: "dive", via: END });
});

test("antarbagian di bawah film digulir biasa, dan di dalam film diserahkan ke film", () => {
  assert.deepEqual(planFor(11700, 16200, END), { kind: "glide" });
  assert.deepEqual(planFor(16200, 11700, END), { kind: "glide" });
  assert.deepEqual(planFor(5000, 0, END), { kind: "film" });
});
