import type { Lang } from "../content/site.ts";

const LOCALE: Record<Lang, string> = { id: "id-ID", en: "en-GB" };

export function fmtNum(value: number, lang: Lang, decimals = 0): string {
  return new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

/** Harga dalam miliar rupiah, misalnya "Rp 12,5 miliar". */
export function fmtPrice(billions: number, lang: Lang): string {
  const decimals = Number.isInteger(billions) ? 0 : Math.round(billions * 100) % 10 === 0 ? 1 : 2;
  const figure = fmtNum(billions, lang, decimals);
  return lang === "id" ? `Rp ${figure} miliar` : `IDR ${figure} billion`;
}

/** Rupiah penuh dibulatkan ke ribuan terdekat. */
export function fmtRupiah(amount: number, lang: Lang): string {
  const rounded = Math.round(amount / 1000) * 1000;
  return `${lang === "id" ? "Rp" : "IDR"} ${fmtNum(rounded, lang)}`;
}

/** Rupiah ringkas untuk angka besar: "Rp 2,61 miliar" atau "Rp 185,4 juta". */
export function fmtShort(amount: number, lang: Lang): string {
  const prefix = lang === "id" ? "Rp" : "IDR";
  if (amount >= 1e9) return `${prefix} ${fmtNum(amount / 1e9, lang, 2)} ${lang === "id" ? "miliar" : "billion"}`;
  if (amount >= 1e6) return `${prefix} ${fmtNum(amount / 1e6, lang, 1)} ${lang === "id" ? "juta" : "million"}`;
  return `${prefix} ${fmtNum(amount, lang)}`;
}
