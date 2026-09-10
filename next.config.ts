import path from "node:path";
import type { NextConfig } from "next";

/**
 * Response headers.
 *
 * This is a static site with no backend, no accounts and no user input, so
 * most of these are defence in depth rather than a fix for anything reachable.
 * The two that do real work here are `frame-ancestors`/X-Frame-Options, which
 * stop the site being framed and passed off as someone else's, and nosniff.
 *
 * The CSP is deliberately Report-Only to begin with: it logs violations to the
 * browser console and blocks nothing. Load the site, confirm the console is
 * clean, then rename the header to `Content-Security-Policy` to enforce it. A
 * CSP that silently breaks the page is worse than no CSP.
 *
 * Fonts are self-hosted by `next/font/google` at build time, so no external
 * font or stylesheet origin needs allowing. `unsafe-inline` on script-src is
 * required by Next's hydration payload, which is inlined without a nonce on a
 * statically exported page; adding nonces would mean rendering every request
 * on a server, which this site otherwise has no need for.
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy-Report-Only", value: csp },
  // Belt and braces with frame-ancestors, for anything that predates CSP.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Nothing here asks for any of these, so nothing should be able to.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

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

  images: {
    /**
     * WebP only, explicitly.
     *
     * GHSA-2xp9-vwfh-vxw4 is an unauthenticated RCE in the image optimiser
     * reachable through AVIF handling. The planes are all WebP, so AVIF was
     * only ever a format the optimiser might negotiate on its own. Naming the
     * formats takes that path off the table independently of the version bump.
     */
    formats: ["image/webp"],
  },

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
