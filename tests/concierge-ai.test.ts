import assert from "node:assert/strict";
import { test } from "node:test";
import { askAi, tidy, turnsOf } from "../src/concierge/ai.ts";
import { FACTS_HEADER, factSheet } from "../src/concierge/facts.ts";
import { CARS, paintsOf } from "../src/content/cars.ts";
import { simulate } from "../src/lib/finance.ts";
import { fmtPrice, fmtShort } from "../src/lib/format.ts";

test("lembar fakta memuat tiap mobil dengan harga, warna, dan cicilan yang sama dengan halaman", () => {
  const sheet = factSheet();
  assert.ok(sheet.startsWith(`${FACTS_HEADER}\n`));
  assert.ok(sheet.length < 14_000, `lembar fakta terlalu panjang: ${sheet.length}`);
  assert.ok(!/undefined|NaN|\[object/.test(sheet));
  for (const car of CARS) {
    assert.ok(sheet.includes(`[${car.id}] ${car.marque} ${car.model}`), car.id);
    assert.ok(sheet.includes(fmtPrice(car.price, "en")), `harga ${car.id}`);
    assert.ok(sheet.includes(fmtShort(simulate(car.price * 1e9, 30, 48).monthly, "en")), `cicilan ${car.id}`);
    for (const paint of paintsOf(car.id)) assert.ok(sheet.includes(paint.name), `${car.id} ${paint.name}`);
  }
  assert.match(sheet, /concept website/);
  assert.match(sheet, /not published by the maker/, "angka yang tidak dirilis pabrikan tidak dikarang");
  assert.match(sheet, /12 months at 3\.9%/);
  assert.match(sheet, /Never say that a car has it, and never say that a car lacks it/, "yang tidak tertulis diperlakukan sebagai tidak diketahui");
});

test("giliran percakapan dipotong dan diakhiri pertanyaan baru", () => {
  const log = [
    { from: "bot" as const, reply: { text: ["Selamat datang."] } },
    { from: "user" as const, text: "ferrari" },
    { from: "bot" as const, reply: { text: ["Ini **Ferrari 296 GTB**.", "Harganya Rp 12,5 miliar."] } },
  ];
  const turns = turnsOf(log, "x".repeat(900));
  assert.deepEqual(turns.map((turn) => turn.role), ["assistant", "user", "assistant", "user"]);
  assert.equal(turns[2].content, "Ini Ferrari 296 GTB. Harganya Rp 12,5 miliar.");
  assert.equal(turns[3].content.length, 400);
  const long = turnsOf(Array.from({ length: 12 }, () => ({ from: "user" as const, text: "a" })), "terakhir");
  assert.equal(long.length, 6);
  assert.equal(long.at(-1)!.content, "terakhir");
});

test("jawaban model dirapikan menjadi paragraf polos", () => {
  assert.deepEqual(tidy("## Judul\n\nIni **Ferrari**.\n- satu\n* dua\n| a | b |\n|---|---|"), ["Judul", "Ini **Ferrari**.", "· satu", "· dua", "| a | b |"]);
  assert.deepEqual(tidy("Tebal **tidak ditutup"), ["Tebal tidak ditutup"]);
  assert.equal(tidy("   \n  "), null);
  assert.equal(tidy(undefined), null);
  assert.equal(tidy({ text: "x" }), null);
  assert.equal(tidy(Array.from({ length: 20 }, (_, index) => `baris ${index}`).join("\n"))!.length, 6);
  assert.ok(tidy("y".repeat(2000))![0].length <= 700);
});

test("layanan AI yang gagal tidak pernah melempar galat", async () => {
  const turns = [{ role: "user" as const, content: "halo" }];
  const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  assert.deepEqual(await askAi("https://contoh.test/api", "id", turns, undefined, reply(200, { reply: "Halo.\nAda yang bisa dibantu?" })), ["Halo.", "Ada yang bisa dibantu?"]);
  assert.equal(await askAi("https://contoh.test/api", "id", turns, undefined, reply(429, { error: "rate_limit" })), null);
  assert.equal(await askAi("https://contoh.test/api", "id", turns, undefined, reply(200, { reply: "" })), null);
  assert.equal(await askAi("https://contoh.test/api", "id", turns, undefined, (async () => { throw new TypeError("network"); }) as unknown as typeof fetch), null);
  assert.equal(await askAi("https://contoh.test/api", "id", turns, undefined, (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch), null);
  const aborted = new AbortController();
  aborted.abort();
  let called = false;
  assert.equal(await askAi("https://contoh.test/api", "id", turns, aborted.signal, (async () => { called = true; return new Response("{}"); }) as unknown as typeof fetch), null);
  assert.equal(called, false);

  let sent: { url: string; body: { lang: string; messages: unknown[] } } | null = null;
  await askAi("https://contoh.test/api", "en", turns, undefined, (async (url: string, init: RequestInit) => {
    sent = { url, body: JSON.parse(String(init.body)) };
    return new Response(JSON.stringify({ reply: "ok" }));
  }) as unknown as typeof fetch);
  assert.deepEqual(sent, { url: "https://contoh.test/api", body: { lang: "en", messages: turns } });
});
