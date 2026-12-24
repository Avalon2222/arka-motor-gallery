import { factSheet } from "@/concierge/facts";

export const dynamic = "force-static";

/** Lembar fakta galeri untuk layanan AI concierge. Dibuat saat build dari data halaman. */
export function GET() {
  return new Response(factSheet(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
