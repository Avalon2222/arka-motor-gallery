"use client";
import { useEffect } from "react";
import { goToHash } from "@/lib/nav";

/** Semua tautan #bagian di halaman digulir halus lewat satu pendengar klik. */
export function SmoothNav() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
      if (!link) return;
      if (goToHash(link.getAttribute("href") ?? "", reduced.matches)) event.preventDefault();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
