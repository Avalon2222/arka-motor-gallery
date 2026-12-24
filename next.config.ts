import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const config: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath: basePath || undefined,
  images: { unoptimized: true },
  reactStrictMode: true,
  // Dua bahasa punya tata letak akar sendiri, jadi halaman 404 dibuat lewat global-not-found.
  experimental: { globalNotFound: true },
};

export default config;
