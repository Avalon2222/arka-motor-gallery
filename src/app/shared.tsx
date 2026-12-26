import type { Metadata, Viewport } from "next";
import { Marcellus, Plus_Jakarta_Sans } from "next/font/google";
import { BASE, SITE_URL, site, type Lang } from "@/content/site";
import "./globals.css";

const display = Marcellus({ weight: "400", subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });

const TEXT: Record<Lang, { title: string; description: string }> = {
  id: {
    title: "Arka Motor Gallery · Showroom mobil mewah di paviliun kaca",
    description: "Sembilan mobil pilihan di tiga hall berdinding kaca. Gulir untuk berjalan dari pagi sampai senja, ganti warna catnya langsung, bandingkan, lalu atur kunjungan privat. Situs konsep.",
  },
  en: {
    title: "Arka Motor Gallery · A luxury car showroom in a glass pavilion",
    description: "Nine hand-picked cars across three glass-walled halls. Scroll to walk from morning to dusk, repaint them live, compare, then book a private viewing. Concept site.",
  },
};

export function metadataFor(lang: Lang): Metadata {
  const text = TEXT[lang];
  const home = `${BASE}/`;
  const english = `${BASE}/en/`;
  const path = lang === "id" ? home : english;
  return {
    metadataBase: new URL(SITE_URL),
    title: text.title,
    description: text.description,
    applicationName: site.name,
    // Demo untuk bisnis fiktif, jadi tidak perlu muncul di mesin pencari.
    robots: { index: false, follow: false },
    alternates: { canonical: path, languages: { id: home, en: english } },
    formatDetection: { telephone: false, date: false, address: false, email: false },
    openGraph: {
      type: "website",
      title: text.title,
      description: text.description,
      siteName: site.name,
      locale: lang === "id" ? "id_ID" : "en_GB",
      url: path,
      images: [{ url: `${BASE}/og.jpg`, width: 1200, height: 630, alt: site.name }],
    },
    twitter: { card: "summary_large_image", title: text.title, description: text.description, images: [`${BASE}/og.jpg`] },
    icons: { icon: `${BASE}/icon.svg` },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0c0b0a",
};

export function Shell({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return (
    <html lang={lang} className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
