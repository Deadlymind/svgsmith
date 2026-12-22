import type { NextConfig } from "next";

/** Everything runs in the browser, so the build writes plain files to `out/` that any web server can hand out. */
const nextConfig: NextConfig = {
  output: "export",
  experimental: { cpus: 2 },
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
