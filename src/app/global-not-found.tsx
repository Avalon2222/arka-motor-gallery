import type { Metadata } from "next";
import { Marcellus, Plus_Jakarta_Sans } from "next/font/google";
import { Mark } from "@/components/Header";
import { BASE, site } from "@/content/site";
import "./globals.css";

const display = Marcellus({ weight: "400", subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: `Halaman tidak ditemukan · ${site.name}`,
  description: "Alamat ini tidak ada di Arka Motor Gallery.",
  robots: { index: false },
  icons: { icon: `${BASE}/icon.svg` },
};

/** Halaman 404 untuk alamat yang tidak ada. Dipakai kedua bahasa, jadi teksnya dua baris. */
export default function GlobalNotFound() {
  return (
    <html lang="id" className={`${display.variable} ${body.variable}`}>
      <body>
        <main className="lost" style={{ backgroundImage: `linear-gradient(180deg, rgba(12, 11, 10, 0.72), rgba(12, 11, 10, 0.94)), url(${BASE}/film/atrium.webp)` }}>
          <a className="lost__brand" href={`${BASE}/`} aria-label={site.name}>
            <Mark size={30} />
            <span>ARKA</span>
          </a>
          <p className="eyebrow">404 · Pintu ini belum ada</p>
          <h1>Hall ini tidak ada di denah.</h1>
          <p className="lost__lead">Alamat yang Anda buka tidak ditemukan. Atrium, sembilan mobil, dan tiga hall masih di tempatnya.</p>
          <p className="lost__lead lost__lead--en" lang="en">
            This address is not on our floor plan. The atrium and all nine cars are right where you left them.
          </p>
          <div className="lost__actions">
            <a className="btn btn--brass" href={`${BASE}/`}>
              Kembali ke atrium
            </a>
            <a className="btn btn--ghost" href={`${BASE}/en/`} lang="en">
              Back to the atrium
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
