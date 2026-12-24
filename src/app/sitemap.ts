import type { MetadataRoute } from "next";
import { BASE, SITE_URL } from "@/content/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const home = `${SITE_URL}${BASE}/`;
  const english = `${SITE_URL}${BASE}/en/`;
  const languages = { id: home, en: english };
  return [
    { url: home, changeFrequency: "monthly", priority: 1, alternates: { languages } },
    { url: english, changeFrequency: "monthly", priority: 0.8, alternates: { languages } },
  ];
}
