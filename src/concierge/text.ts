/** Membaca pertanyaan pengunjung: merapikan teks, mencari kata, dan memaafkan salah ketik. */

/** Huruf kecil tanpa tanda baca, diapit spasi supaya pencarian kata utuh cukup dengan includes. */
export function words(text: string): string {
  const flat = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return ` ${flat} `;
}

/** Ada salah satu frasa? Frasa berakhiran * dicocokkan sebagai awalan kata. */
export function has(w: string, list: readonly string[]): boolean {
  return list.some((item) => (item.endsWith("*") ? w.includes(` ${item.slice(0, -1)}`) : w.includes(` ${item} `)));
}

/** Posisi pertama sebuah frasa utuh, -1 bila tidak ada. */
export function at(w: string, phrase: string): number {
  return w.indexOf(` ${phrase} `);
}

/** Jarak sunting dengan pertukaran dua huruf bersebelahan dihitung satu langkah. */
export function distance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) => {
    const row = new Array<number>(cols).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j < cols; j++) d[0][j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Kata yang nyaris sama dengan salah satu nama, misalnya "lamborgini" atau "ferari". */
export function near(token: string, names: readonly string[]): string | null {
  if (token.length < 5) return null;
  let best: string | null = null;
  let bestGap = 9;
  for (const name of names) {
    if (Math.abs(name.length - token.length) > 2) continue;
    const allowed = name.length >= 8 ? 2 : 1;
    const gap = distance(token, name);
    if (gap <= allowed && gap < bestGap) {
      best = name;
      bestGap = gap;
    }
  }
  return best;
}

/** Angka dengan koma atau titik desimal. */
const NUM = "(\\d+(?:[.,]\\d+)?)";
const toNum = (text: string) => Number(text.replace(",", "."));

export interface Budget {
  /** Dalam miliar rupiah. */
  amount: number;
  dir: "max" | "min";
}

/** "di bawah 5 miliar", "budget 3M", "over 10 billion", "800 juta". */
export function readBudget(raw: string): Budget | null {
  const text = raw.toLowerCase();
  const big = text.match(new RegExp(`${NUM}\\s*(miliar|milyar|milliar|billion|bio|bn|m|b)(?![a-z0-9])`));
  const small = text.match(new RegExp(`${NUM}\\s*(juta|jt|million|mio)(?![a-z])`));
  let amount: number | null = null;
  if (big) amount = toNum(big[1]);
  else if (small) amount = toNum(small[1]) / 1000;
  if (amount === null || !Number.isFinite(amount) || amount <= 0) return null;
  const min = /(di ?atas|lebih dari|minimal|min\.?\s|mulai dari|over|above|more than|at least|upwards?)/.test(text);
  return { amount, dir: min ? "min" : "max" };
}

/** Uang muka dalam persen: "dp 30%", "uang muka 40 persen", "25% down". */
export function readDp(raw: string): number | null {
  const text = raw.toLowerCase();
  const after = text.match(/(?:\bdp\b|uang muka|down ?payment|deposit)\D{0,14}?(\d{1,2})\s*(?:%|persen|percent)?/);
  const before = text.match(/(\d{1,2})\s*(?:%|persen|percent)/);
  const found = after ?? before;
  if (!found) return null;
  const value = Number(found[1]);
  return value >= 1 && value <= 99 ? value : null;
}

/** Tenor dalam bulan: "3 tahun", "36 bulan", "5 years". */
export function readTenor(raw: string): number | null {
  const text = raw.toLowerCase();
  const years = text.match(/(\d{1,2})\s*(?:tahun|thn|th|years?|yrs?)(?![a-z])/);
  if (years) return Number(years[1]) * 12;
  const months = text.match(/(\d{1,3})\s*(?:bulan|bln|months?|mo)(?![a-z])/);
  if (months) return Number(months[1]);
  return null;
}
