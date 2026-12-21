import type { NextConfig } from "next";

// A static export: the Python container serves web/out at "/" next to /api/*.
// In development, run the API on :8000 with STETHO_DEV_ORIGIN=http://localhost:3000 and
// start Next with NEXT_PUBLIC_API_BASE=http://127.0.0.1:8000.
const config: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default config;
