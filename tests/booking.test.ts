import assert from "node:assert/strict";
import { test } from "node:test";
import { HALLS } from "../src/content/cars.ts";
import { BEST_LIGHT, SLOTS, bookingCode, buildIcs, jakartaDate, upcomingDays } from "../src/lib/booking.ts";

test("tanggal mengikuti Jakarta, bukan zona waktu pengunjung", () => {
  // 24 Des 2026 18.30 UTC sudah 25 Des 01.30 di Jakarta
  assert.deepEqual(jakartaDate(new Date("2026-12-24T18:30:00Z")), { y: 2026, m: 12, d: 25 });
  assert.deepEqual(jakartaDate(new Date("2026-12-24T16:59:00Z")), { y: 2026, m: 12, d: 24 });
});

test("pilihan hari: empat belas hari mulai besok, Senin tutup", () => {
  const days = upcomingDays(new Date("2026-12-24T03:00:00Z"));
  assert.equal(days.length, 14);
  assert.equal(days[0].iso, "2026-12-25");
  assert.equal(days[13].iso, "2027-01-07");
  assert.deepEqual(
    days.filter((d) => d.closed).map((d) => d.iso),
    ["2026-12-28", "2027-01-04"],
  );
  assert.ok(days.every((d) => d.closed === (d.weekday === 1)));
});

test("daftar hari melewati pergantian tahun dan tahun kabisat dengan benar", () => {
  const days = upcomingDays(new Date("2028-02-27T05:00:00Z"), 3);
  assert.deepEqual(
    days.map((d) => d.iso),
    ["2028-02-28", "2028-02-29", "2028-03-01"],
  );
});

test("tiap hall punya jam cahaya terbaik yang memang tersedia", () => {
  for (const hall of HALLS) {
    const slots = BEST_LIGHT[hall.id];
    assert.ok(slots.length > 0);
    for (const slot of slots) assert.ok(SLOTS.includes(slot));
  }
});

test("kode kunjungan stabil dan tidak bergantung urutan mobil", () => {
  const a = bookingCode("2026-12-27", "11.30", ["ferrari-296-gtb", "range-rover-sv"], "Raka Wiratama");
  const b = bookingCode("2026-12-27", "11.30", ["range-rover-sv", "ferrari-296-gtb"], "  raka wiratama ");
  assert.equal(a, b);
  assert.match(a, /^ARK-2712-[0-9A-Z]{4}$/);
  assert.notEqual(a, bookingCode("2026-12-27", "13.00", ["ferrari-296-gtb", "range-rover-sv"], "Raka Wiratama"));
});

test("berkas kalender: 11.30 WIB menjadi 04.30 UTC, durasi 90 menit", () => {
  const ics = buildIcs({ iso: "2026-12-27", slot: "11.30", code: "ARK-2712-TEST", title: "Kunjungan privat", description: "Ferrari 296 GTB, Blu Corsa; dua tamu", location: "Arka Motor Gallery, Jakarta Selatan" });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR"));
  assert.ok(ics.includes("DTSTART:20261227T043000Z"));
  assert.ok(ics.includes("DTEND:20261227T060000Z"));
  assert.ok(ics.includes("UID:ARK-2712-TEST@arka-motor-gallery"));
  assert.ok(ics.includes("DESCRIPTION:Ferrari 296 GTB\\, Blu Corsa\\; dua tamu"));
  assert.ok(ics.trimEnd().endsWith("END:VCALENDAR"));
});

test("jam pertama 10.00 WIB jatuh di 03.00 UTC hari yang sama", () => {
  const ics = buildIcs({ iso: "2027-01-01", slot: "10.00", code: "X", title: "t", description: "d", location: "l" });
  assert.ok(ics.includes("DTSTART:20270101T030000Z"));
  assert.ok(ics.includes("DTEND:20270101T043000Z"));
});
