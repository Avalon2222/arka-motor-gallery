/** Keadaan cat sebuah mobil untuk shader: warna asal, warna tujuan, dan kemajuan sapuannya. */
import { PAINT, paintBySlug } from "../content/cars.ts";
import { IDENTITY_PAINT, srgbToLinear, type PaintSpec, type PaintState } from "./gl.ts";

export const SWEEP_MS = 1150;

export interface Sweep {
  from: string;
  to: string;
  start: number;
}

export function paintSpec(id: string, slug: string, k: number): PaintSpec {
  const paint = paintBySlug(id, slug);
  if (!paint.hex) return IDENTITY_PAINT;
  const lin = srgbToLinear(paint.hex);
  return { rgb: [lin[0] * k, lin[1] * k, lin[2] * k], lift: paint.lift, neutral: paint.neutral, gloss: paint.gloss };
}

/** meta: kunci data cat di paint.json (bisa berbeda dari id mobil, misalnya foto penutup). */
export function sweepState(id: string, meta: string, sweep: Sweep, now: number, hold: number | null = null): PaintState {
  const info = PAINT[meta];
  const raw = hold !== null && sweep.from !== sweep.to ? hold : Math.min(Math.max((now - sweep.start) / SWEEP_MS, 0), 1);
  const t = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
  return { from: paintSpec(id, sweep.from, info.k), to: paintSpec(id, sweep.to, info.k), t: raw >= 1 ? 1 : t, src: info.a };
}
