export type Lang = "id" | "en";
export type T = { id: string; en: string };

export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://arka-motor-gallery.vercel.app";

/** Awalan jalur untuk berkas di folder public. */
export const asset = (path: string) => `${BASE}${path}`;

export const site = {
  name: "Arka Motor Gallery",
  short: "Arka",
  /** Situs konsep: bukan diler resmi merek mana pun. */
  official: false,
  city: "Jakarta Selatan",
  area: { id: "Kawasan Senopati, Jakarta Selatan", en: "Senopati district, South Jakarta" } as T,
  hours: { id: "Selasa sampai Minggu, 10.00 sampai 19.00 WIB", en: "Tuesday to Sunday, 10 am to 7 pm (Jakarta time)" } as T,
  maker: { name: "ADFA STONES", url: "https://adfastones.com" },
  repo: "https://github.com/Avalon2222/arka-motor-gallery",
};

export const t = (text: T, lang: Lang) => text[lang];
