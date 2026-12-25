/**
 * Open Graph card.
 *
 * Rendered at build time by next/og (satori under the hood). Satori cannot
 * resolve CSS custom properties, so colours come from lib/tokens, which reads
 * the actual stylesheet at build time — a colour that changes in globals.css
 * changes on the social card too, without touching this file.
 *
 * Edge runtime is skipped here: lib/tokens reads the filesystem, which is not
 * available in the edge sandbox.
 */

import { ImageResponse } from "next/og";
import { profile } from "@/lib/content";
import { token } from "@/lib/tokens";

export const alt = `${profile.name} / portfolio`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const ink = token("--ink");
  const paper = token("--paper");

  return new ImageResponse(
    (
      <div
        style={{
          background: ink,
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "flex-end",
          padding: "80px",
        }}
      >
        {/* Same mark as app/icon.svg. Literal hex for the same reason as there. */}
        <svg
          width="260"
          height="260"
          viewBox="0 0 32 32"
          style={{ position: "absolute", top: 185, right: 80 }}
        >
          <rect width="32" height="32" fill="#4B66E0" />
          <path
            d="M4.6 26 11.2 6H14.4L22.6 19.6V6H26.8V26H23.4L13 12.4 8.9 26Z"
            fill="#FFFFFF"
          />
        </svg>

        {/* Eyebrow — matches hero-eyebrow */}
        <p
          style={{
            fontSize: 13,
            letterSpacing: "0.14em",
            color: paper,
            opacity: 0.6,
            textTransform: "uppercase" as const,
            margin: "0 0 20px",
            fontFamily: "ui-monospace, 'Courier New', monospace",
          }}
        >
          HELLO, I&apos;M
        </p>

        {/* Name — two lines, 120px, matches the hero h1 spirit */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 0,
            margin: "0 0 48px",
          }}
        >
          {["Awais", "Nadeem"].map((line) => (
            <span
              key={line}
              style={{
                fontSize: 128,
                fontWeight: 400,
                lineHeight: 0.92,
                color: paper,
                fontFamily: "Georgia, 'Times New Roman', serif",
              }}
            >
              {line}
            </span>
          ))}
        </div>

        {/* Lead line */}
        <p
          style={{
            fontSize: 22,
            color: paper,
            opacity: 0.7,
            margin: 0,
            maxWidth: 600,
            lineHeight: 1.45,
            fontFamily: "system-ui, sans-serif",
          }}
        >
          I build and ship complete products, from idea to production.
        </p>
      </div>
    ),
    { ...size },
  );
}
