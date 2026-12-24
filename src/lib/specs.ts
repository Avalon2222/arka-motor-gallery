/** Angka utama tiap mobil untuk film, katalog, dan tabel banding. */
import type { Car } from "../content/cars.ts";
import type { Copy } from "../content/copy.ts";
import type { Lang } from "../content/site.ts";
import { fmtNum, fmtPrice } from "./format.ts";

export interface Figure {
  key: string;
  label: string;
  /** Label ringkas untuk kolom sempit. */
  short: string;
  /** Angka untuk dihitung naik; null bila hanya teks. */
  value: number | null;
  decimals: number;
  unit: string;
  prefix: string;
  /** Teks pengganti bila value null. */
  text: string;
}

function power(car: Car, c: Copy): Figure {
  return { key: "power", label: c.car.power, short: c.car.power, value: car.power, decimals: 0, unit: car.powerUnit, prefix: "", text: "" };
}
function torque(car: Car, c: Copy): Figure {
  return { key: "torque", label: c.car.torque, short: c.car.torque, value: car.torque, decimals: 0, unit: "Nm", prefix: "", text: "" };
}
function zero(car: Car, c: Copy): Figure {
  return {
    key: "zero",
    label: c.car.zero,
    short: c.car.zero,
    value: car.zero100,
    decimals: 1,
    unit: c.car.sec,
    prefix: car.zeroApprox ? "±" : "",
    text: "–",
  };
}
function vmax(car: Car, c: Copy): Figure {
  return { key: "vmax", label: c.car.vmax, short: c.car.vmaxShort, value: car.vmax, decimals: 0, unit: "km/h", prefix: car.vmaxNote === "over" ? ">" : "", text: "" };
}

/** Empat angka yang paling bercerita untuk tiap hall. */
export function headline(car: Car, c: Copy): Figure[] {
  if (car.hall === "sport") return [power(car, c), zero(car, c), vmax(car, c), torque(car, c)];
  if (car.hall === "jelajah") {
    return [
      power(car, c),
      torque(car, c),
      { key: "wading", label: c.car.wading, short: c.car.wading, value: car.wading ?? null, decimals: 0, unit: "mm", prefix: "", text: "–" },
      { key: "clearance", label: c.car.clearance, short: c.car.clearance, value: car.clearance ?? null, decimals: 0, unit: "mm", prefix: "", text: "–" },
    ];
  }
  return [
    power(car, c),
    torque(car, c),
    { key: "seats", label: c.car.seats, short: c.car.seats, value: car.seatsMax, decimals: 0, unit: "", prefix: "", text: "" },
    { key: "length", label: c.car.length, short: c.car.length, value: car.length, decimals: 0, unit: "mm", prefix: "", text: "" },
  ];
}

export function figureText(fig: Figure, lang: Lang): string {
  if (fig.value === null) return fig.text;
  return `${fig.prefix}${fmtNum(fig.value, lang, fig.decimals)}${fig.unit ? ` ${fig.unit}` : ""}`;
}

/** Ringkasan satu baris untuk label panel hall. */
export function teaser(car: Car, c: Copy, lang: Lang): string {
  const figs = headline(car, c);
  return `${figureText(figs[0], lang)} · ${figureText(figs[1], lang)}`;
}

export interface Row {
  key: string;
  label: string;
  cells: string[];
  /** Indeks sel terbaik, kosong bila baris tidak dinilai. */
  best: number[];
}

type Better = "high" | "low" | null;

function pickBest(values: (number | null)[], better: Better): number[] {
  if (!better) return [];
  const real = values.filter((v): v is number => v !== null);
  if (real.length < 2) return [];
  const top = better === "high" ? Math.max(...real) : Math.min(...real);
  if (real.every((v) => v === top)) return [];
  return values.flatMap((v, i) => (v === top ? [i] : []));
}

/** Baris tabel banding untuk sampai tiga mobil. */
export function compareRows(cars: Car[], c: Copy, lang: Lang): Row[] {
  const num = (key: string, label: string, pick: (car: Car) => number | null, text: (car: Car) => string, better: Better): Row => ({
    key,
    label,
    cells: cars.map(text),
    best: pickBest(cars.map(pick), better),
  });
  const plain = (key: string, label: string, text: (car: Car) => string): Row => ({ key, label, cells: cars.map(text), best: [] });
  return [
    num("price", c.compare.rowPrice, (car) => car.price, (car) => fmtPrice(car.price, lang), null),
    plain("engine", c.dossier.engine, (car) => car.engine[lang]),
    num("power", c.car.power, (car) => car.power, (car) => `${fmtNum(car.power, lang)} ${car.powerUnit}`, "high"),
    num("torque", c.car.torque, (car) => car.torque, (car) => `${fmtNum(car.torque, lang)} Nm`, "high"),
    num("zero", c.car.zero, (car) => car.zero100, (car) => (car.zero100 === null ? c.car.notPublished : `${car.zeroApprox ? "±" : ""}${fmtNum(car.zero100, lang, 1)} ${c.car.sec}`), "low"),
    num("vmax", c.car.vmax, (car) => car.vmax, (car) => `${car.vmaxNote === "over" ? "> " : ""}${fmtNum(car.vmax, lang)} km/h${car.vmaxNote === "limited" ? ` (${c.car.limited})` : ""}`, "high"),
    plain("gearbox", c.dossier.gearbox, (car) => car.gearbox[lang]),
    plain("drive", c.dossier.drive, (car) => car.drive[lang]),
    num("seats", c.car.seats, (car) => car.seatsMax, (car) => car.seats[lang], "high"),
    num("length", c.car.length, (car) => car.length, (car) => `${fmtNum(car.length, lang)} mm`, null),
    num("wheelbase", c.dossier.wheelbase, (car) => car.wheelbase, (car) => `${fmtNum(car.wheelbase, lang)} mm`, "high"),
  ];
}
