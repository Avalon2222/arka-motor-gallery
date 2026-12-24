/** Jadwal kunjungan privat: daftar hari, jam, kode, dan berkas kalender. */
import type { HallId } from "../content/cars.ts";

export const SLOTS = ["10.00", "11.30", "13.00", "14.30", "16.00", "17.30"] as const;
export type Slot = (typeof SLOTS)[number];

/** Jam dengan cahaya terbaik untuk tiap hall. */
export const BEST_LIGHT: Record<HallId, Slot[]> = {
  sport: ["10.00", "11.30"],
  jelajah: ["13.00", "14.30"],
  keluarga: ["16.00", "17.30"],
};

export interface Day {
  /** Tanggal lokal Jakarta, "2027-01-05". */
  iso: string;
  weekday: number;
  closed: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Tanggal kalender di Jakarta (UTC+7) untuk sebuah saat. */
export function jakartaDate(now: Date): { y: number; m: number; d: number } {
  const shifted = new Date(now.getTime() + 7 * 3600 * 1000);
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth() + 1, d: shifted.getUTCDate() };
}

/** Empat belas hari ke depan mulai besok; galeri tutup tiap Senin. */
export function upcomingDays(now: Date, count = 14): Day[] {
  const { y, m, d } = jakartaDate(now);
  const days: Day[] = [];
  for (let i = 1; i <= count; i++) {
    const date = new Date(Date.UTC(y, m - 1, d + i));
    const weekday = date.getUTCDay();
    days.push({ iso: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`, weekday, closed: weekday === 1 });
  }
  return days;
}

/** Kode kunjungan yang stabil untuk isian yang sama. */
export function bookingCode(iso: string, slot: string, cars: string[], name: string): string {
  const text = `${iso}|${slot}|${[...cars].sort().join(",")}|${name.trim().toLowerCase()}`;
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const tail = (hash >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(-4);
  const [, month, day] = iso.split("-");
  return `ARK-${day}${month}-${tail}`;
}

function icsStamp(iso: string, slot: string, plusMinutes = 0): string {
  const [y, m, d] = iso.split("-").map(Number);
  const [hh, mm] = slot.split(".").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d, hh - 7, mm + plusMinutes));
  return `${utc.getUTCFullYear()}${pad(utc.getUTCMonth() + 1)}${pad(utc.getUTCDate())}T${pad(utc.getUTCHours())}${pad(utc.getUTCMinutes())}00Z`;
}

const esc = (text: string) => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/** Berkas .ics satu acara berdurasi 90 menit, waktu Jakarta. */
export function buildIcs(opts: { iso: string; slot: string; code: string; title: string; description: string; location: string }): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Arka Motor Gallery//Kunjungan//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${opts.code}@arka-motor-gallery`,
    `DTSTAMP:${icsStamp(opts.iso, "00.00")}`,
    `DTSTART:${icsStamp(opts.iso, opts.slot)}`,
    `DTEND:${icsStamp(opts.iso, opts.slot, 90)}`,
    `SUMMARY:${esc(opts.title)}`,
    `DESCRIPTION:${esc(opts.description)}`,
    `LOCATION:${esc(opts.location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
