import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // daily photo updates send several (already compressed) photos at once
    serverActions: { bodySizeLimit: "40mb" },
  },
  poweredByHeader: false,
  // pdfkit reads its built-in font files from disk at runtime, so it must not be bundled
  serverExternalPackages: ["pdfkit"],
};

export default nextConfig;
