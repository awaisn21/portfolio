import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    // Pin the root so Turbopack ignores the stray package-lock.json in the
    // parent (home) directory when detecting the project root.
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
