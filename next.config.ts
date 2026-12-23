import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Page views are written to the demo audit log from effects; strict mode would log each twice.
  reactStrictMode: false,
  // This folder has its own lockfile; do not pick up one from a parent folder.
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
