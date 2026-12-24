"use client";
import { useEffect, useRef } from "react";
import type { Lang } from "@/content/site";
import { fmtNum } from "@/lib/format";

/** Angka yang menghitung naik saat `play` menyala. Tanpa JS tetap menampilkan angka akhirnya. */
export function CountUp({ value, decimals = 0, lang, play }: { value: number; decimals?: number; lang: Lang; play: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const played = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!play) {
      played.current = false;
      return;
    }
    if (played.current) return;
    played.current = true;
    const start = performance.now();
    const duration = 950;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = fmtNum(value * eased, lang, decimals);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = fmtNum(value, lang, decimals);
    };
  }, [play, value, decimals, lang]);
  return <span ref={ref}>{fmtNum(value, lang, decimals)}</span>;
}
