import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    // Pin the root so Turbopack ignores the stray package-lock.json in the
    // parent (home) directory when detecting the project root.
    root: path.resolve(__dirname),
    rules: {
      // Shaders live in `shaders/*.glsl` and are imported as strings. See
      // `shaders/raw-glsl-loader.cjs`.
      "*.glsl": {
        loaders: ["./shaders/raw-glsl-loader.cjs"],
        as: "*.js",
      },
    },
  },
};

export default nextConfig;
