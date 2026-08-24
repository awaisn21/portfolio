/**
 * The Open Graph card.
 *
 * What a link to this site looks like when it is pasted into Slack, LinkedIn,
 * X or iMessage — for a portfolio that is often the first thing a recruiter
 * sees, so it is treated as part of the page rather than an afterthought.
 *
 * The composition is the site's own: the room on the left (name, one line,
 * location) and the aperture on the right, its slats standing part-open with
 * the key light behind them. Nothing here is a second design.
 *
 * Every colour, size and space comes from `app/globals.css` through
 * `lib/tokens.ts`; every word comes from `lib/content.ts`. Neither is restated
 * in this file. The fluid type scale is taken at its 1440px upper bound —
 * `tokenPx` explains why — because a 1200×630 canvas has no viewport to be
 * fluid against.
 */

import { ImageResponse } from "next/og";
import { profile } from "@/lib/content";
import { token, tokenNumber, tokenPx } from "@/lib/tokens";

export const alt = `${profile.name} — ${profile.oneLiner}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Slat widths in px, centre outward, mirroring the aperture in the hero. */
const SLATS = [3, 5, 9, 16, 26, 16, 9, 5, 3];

/**
 * Bricolage Grotesque, the display face from `docs/design.md`.
 *
 * satori cannot use the font `next/font` compiles for the browser — that is
 * woff2, which it does not read — so the card fetches the TrueType build at
 * render time. If the network is unavailable the card still renders in the
 * default face rather than failing the build; the composition carries it.
 */
async function displayFont(): Promise<
  { name: string; data: ArrayBuffer; weight: 600; style: "normal" }[] | undefined
> {
  try {
    const api =
      "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600";
    // No user-agent header: Google serves TrueType to clients it does not
    // recognise as a modern browser, and woff2 to ones it does.
    const css = await fetch(api).then((res) => res.text());
    const url = /src:\s*url\((https:\/\/[^)]+\.(?:ttf|otf))\)/.exec(css)?.[1];
    if (!url) return undefined;

    const data = await fetch(url).then((res) => res.arrayBuffer());
    return [{ name: "Bricolage Grotesque", data, weight: 600, style: "normal" }];
  } catch {
    return undefined;
  }
}

export default async function OpenGraphImage() {
  const ink = token("--color-ink");
  const chalk = token("--color-chalk");
  const ash = token("--color-ash");
  const sodium = token("--color-sodium");
  const hairline = token("--color-hairline");

  const nameSize = tokenPx("--text-h2");
  const leadSize = tokenPx("--text-h3");
  const metaSize = tokenPx("--text-lead");
  const trackMeta = tokenPx("--text-meta--letter-spacing", metaSize);
  const trackName = tokenPx("--text-h2--letter-spacing", nameSize);

  const md = tokenPx("--spacing-md");
  const widest = Math.max(...SLATS);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: ink,
          color: chalk,
          fontFamily: "Bricolage Grotesque, sans-serif",
        }}
      >
        {/* The room. */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: md,
            padding: tokenPx("--spacing-2xl"),
          }}
        >
          <div
            style={{
              fontSize: metaSize,
              letterSpacing: trackMeta,
              textTransform: "uppercase",
              color: ash,
            }}
          >
            Portfolio
          </div>

          <div
            style={{
              fontSize: nameSize,
              lineHeight: tokenNumber("--text-h2--line-height"),
              letterSpacing: trackName,
            }}
          >
            {profile.name}
          </div>

          <div
            style={{
              fontSize: leadSize,
              lineHeight: tokenNumber("--text-lead--line-height"),
              color: ash,
              maxWidth: 640,
            }}
          >
            {profile.oneLiner}
          </div>

          <div
            style={{
              marginTop: md,
              paddingTop: md,
              borderTop: `1px solid ${hairline}`,
              fontSize: metaSize,
              letterSpacing: trackMeta,
              textTransform: "uppercase",
              color: ash,
            }}
          >
            {profile.location}
          </div>
        </div>

        {/* The aperture, part open, key light behind it. */}
        <div
          style={{
            width: 380,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: tokenPx("--spacing-sm"),
            borderLeft: `1px solid ${hairline}`,
          }}
        >
          {SLATS.map((width, index) => (
            <div
              key={index}
              style={{
                width,
                height: size.height - tokenPx("--spacing-4xl"),
                borderRadius: width / 2,
                // The key light is brightest at the centre of the sweep and
                // falls off toward the frame, as it does in the hero.
                background: `linear-gradient(to bottom, ${ink}, ${sodium}, ${ink})`,
                opacity: 0.35 + 0.65 * (width / widest),
              }}
            />
          ))}
        </div>
      </div>
    ),
    { ...size, fonts: await displayFont() },
  );
}
