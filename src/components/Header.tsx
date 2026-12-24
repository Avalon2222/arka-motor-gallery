"use client";
import { useEffect, useState } from "react";
import type { Copy } from "@/content/copy";
import { BASE, site } from "@/content/site";

export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <path d="M5 23a11 11 0 0 1 22 0" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M16 3v5M5.4 8.4l3.2 3.4M26.6 8.4l-3.2 3.4M2 23h28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M10 28h12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Header({ c }: { c: Copy }) {
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  const links = [
    { href: "#galeri", label: c.nav.gallery },
    { href: "#katalog", label: c.nav.catalog },
    { href: "#bandingkan", label: c.nav.compare },
    { href: "#simulasi", label: c.nav.finance },
    { href: "#kunjungan", label: c.nav.visit },
  ];

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    const check = () => {
      const film = document.getElementById("galeri");
      setSolid(film ? film.getBoundingClientRect().bottom < 70 : true);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);

  return (
    <>
      <header className="top" data-solid={solid ? "1" : "0"}>
        <a className="logo" href="#top" aria-label={site.name}>
          <Mark />
          <b>ARKA</b>
          <small>
            Motor
            <br />
            Gallery
          </small>
        </a>
        <span className="pill" title={c.concept}>
          {c.langName === "English" ? "Concept" : "Konsep"}
        </span>
        <nav className="top__nav" aria-label={c.nav.menu}>
          {links.map((link) => (
            <a href={link.href} key={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <a className="top__lang" href={`${BASE}${c.otherLangHref}`} hrefLang={c.otherLangShort.toLowerCase()} lang={c.otherLangShort.toLowerCase()} aria-label={c.otherLang}>
          {c.otherLangShort}
        </a>
        <a className="btn btn--brass btn--sm" href="#kunjungan">
          {c.nav.cta}
        </a>
        <button type="button" className="top__menu" aria-expanded={open} aria-controls="drawer" aria-label={open ? c.nav.close : c.nav.menu} onClick={() => setOpen((value) => !value)}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            {open ? <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /> : <path d="M3 8h18M3 16h18" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />}
          </svg>
        </button>
      </header>
      <nav className="drawer" id="drawer" data-open={open ? "1" : "0"} aria-label={c.nav.menu} inert={!open}>
        {links.map((link) => (
          <a href={link.href} key={link.href} onClick={() => setOpen(false)}>
            {link.label}
          </a>
        ))}
        <a className="btn btn--brass" href="#kunjungan" onClick={() => setOpen(false)}>
          {c.nav.cta}
        </a>
      </nav>
    </>
  );
}
