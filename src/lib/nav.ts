/**
 * Pindah bagian dengan gulir halus. Film gulir panjangnya belasan layar, jadi navigasi yang
 * melewatinya tidak memutar ulang adegan: gambar film ditahan, lalu halaman cukup bergeser satu layar.
 */
import { glideMs, glideTo, jumpScroll, stopGlide } from "./glide.ts";

/** Bagian film yang dibutuhkan navigasi. */
export interface FilmPort {
  bounds(): { top: number; end: number };
  pin(u: number | null, dissolve?: boolean): void;
  release(dissolve?: boolean): void;
  goTo(stop: number): void;
}

let film: FilmPort | null = null;

export function setFilm(port: FilmPort | null): void {
  film = port;
}

export type Plan =
  /** Gulir biasa, tidak ada film di antaranya. */
  | { kind: "glide" }
  /** Dari bawah film ke puncak halaman: tampilkan adegan pembuka, naik ke ujung film, lalu lompat. */
  | { kind: "rise"; via: number }
  /** Dari dalam film ke bagian di bawahnya: tahan adegan sekarang, lompat ke ujung film, lalu turun. */
  | { kind: "dive"; via: number }
  /** Asal dan tujuan sama-sama di dalam film. */
  | { kind: "film" };

/** end: posisi gulir tempat film selesai, null bila film tidak berjalan (mode tanpa animasi). */
export function planFor(from: number, to: number, end: number | null): Plan {
  if (end === null) return { kind: "glide" };
  const fromFilm = from < end - 2;
  const toFilm = to < end - 2;
  if (fromFilm && toFilm) return { kind: "film" };
  if (!fromFilm && toFilm) return { kind: "rise", via: end };
  if (fromFilm && !toFilm) return { kind: "dive", via: end };
  return { kind: "glide" };
}

/** Jalankan navigasi ke #hash. Mengembalikan false bila tujuannya tidak ada di halaman. */
export function goToHash(hash: string, reduced: boolean): boolean {
  let id = hash.replace(/^#/, "");
  try {
    id = decodeURIComponent(id);
  } catch {
    return false;
  }
  const el = id && id !== "top" ? document.getElementById(id) : null;
  if (id && id !== "top" && !el) return false;
  stopGlide();
  const from = window.scrollY;
  const margin = el ? parseFloat(getComputedStyle(el).scrollMarginTop) || 0 : 0;
  const limit = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const to = el ? Math.min(Math.max(0, el.getBoundingClientRect().top + from - margin), limit) : 0;
  window.history.replaceState(null, "", to > 0 ? `#${id}` : `${window.location.pathname}${window.location.search}`);
  if (el && to > 0) {
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  }
  if (reduced) {
    jumpScroll(to);
    return true;
  }
  const port = film;
  const plan = planFor(from, to, port ? port.bounds().end : null);
  if (plan.kind === "glide" || !port) {
    glideTo(to, glideMs(to - from));
  } else if (plan.kind === "film") {
    if (to <= port.bounds().top + 2) port.goTo(0);
    else glideTo(to, glideMs(to - from));
  } else if (plan.kind === "rise") {
    port.pin(0);
    glideTo(plan.via, glideMs(from - plan.via), (finished) => {
      if (finished) {
        jumpScroll(to);
        port.release();
      } else {
        port.release(true);
      }
    });
  } else {
    port.pin(null);
    jumpScroll(plan.via);
    glideTo(to, glideMs(to - plan.via), () => port.release(true));
  }
  return true;
}
