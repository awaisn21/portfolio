/**
 * Design tokens, read from `app/globals.css` at build time.
 *
 * Server-only. Do not import this from a client component — it touches the
 * filesystem.
 *
 * The Open Graph card is rendered by satori (`next/og`), which paints to a
 * bitmap and therefore cannot resolve a CSS custom property: it needs literal
 * colour and size values. CLAUDE.md forbids hardcoding those, and copying the
 * palette into a second file is how a token layer stops being the source of
 * truth. So this module parses the real stylesheet instead, and a colour that
 * changes in `app/globals.css` changes on the social card too.
 *
 * `throwing` rather than falling back on a default: a silent fallback would
 * ship an off-palette card that nobody would notice until it was in someone's
 * feed, and the build is the right place to fail.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

const STYLESHEET = path.join(process.cwd(), "app", "globals.css");

function readTokens(): ReadonlyMap<string, string> {
  const css = readFileSync(STYLESHEET, "utf8");
  const found = new Map<string, string>();

  // Custom property declarations only: `--name: value;`. Enough for the flat
  // token block in `app/globals.css`; this is not a CSS parser.
  const declaration = /(--[a-z0-9-]+)\s*:\s*([^;{}]+);/gi;
  for (const [, name, value] of css.matchAll(declaration)) {
    if (!found.has(name)) found.set(name, value.trim());
  }

  return found;
}

const tokens = readTokens();

/** The value of a design token, e.g. `token("--color-sodium")`. */
export function token(name: string): string {
  const value = tokens.get(name);
  if (value === undefined) {
    throw new Error(
      `Design token ${name} is not declared in app/globals.css. ` +
        `Add it there (and to docs/design.md) rather than writing the value here.`,
    );
  }
  return value;
}

const ROOT_FONT_SIZE = 16;

/**
 * A token resolved to a number of pixels.
 *
 * The type scale in `docs/design.md` is fluid — `clamp(min, preferred, max)`.
 * The Open Graph card is a fixed 1200×630 canvas with no viewport to be fluid
 * against, so it takes the scale's upper bound: the size the token resolves to
 * at the 1440px breakpoint. `rem` is converted at the browser default of 16px,
 * which is what the site's own `rem` values are authored against.
 */
export function tokenPx(name: string, emBase?: number): number {
  const raw = token(name);
  const clamped = /clamp\(\s*[^,]+,\s*[^,]+,\s*([^)]+)\)/.exec(raw);
  const value = (clamped ? clamped[1] : raw).trim();

  const measure = /^(-?[\d.]+)(rem|px|em)$/.exec(value);
  if (!measure) {
    throw new Error(
      `Design token ${name} ("${raw}") is not a length in px, rem or em.`,
    );
  }

  const size = Number(measure[1]);
  if (measure[2] === "px") return size;
  if (measure[2] === "rem") return size * ROOT_FONT_SIZE;

  if (emBase === undefined) {
    throw new Error(
      `Design token ${name} ("${raw}") is relative to a font size; ` +
        `pass the size it is being used at as the second argument.`,
    );
  }
  return size * emBase;
}

/** A unitless token, such as a line height. */
export function tokenNumber(name: string): number {
  const value = Number(token(name));
  if (!Number.isFinite(value)) {
    throw new Error(`Design token ${name} ("${token(name)}") is not a number.`);
  }
  return value;
}
