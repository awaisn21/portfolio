"use client";

/**
 * Reading design tokens from the DOM.
 *
 * The signature aperture is drawn with WebGL, and a three.js material needs a
 * colour as a JavaScript value rather than a CSS class. CLAUDE.md forbids a
 * component from containing a raw hex value, so instead of copying the palette
 * into TypeScript this module reads the same custom properties that
 * `app/globals.css` defines from `docs/design.md`. There is still exactly one
 * place a colour is written down.
 */

/** The palette values the aperture needs. Names match `docs/design.md`. */
export interface Palette {
  readonly ink: string;
  readonly slate: string;
  readonly sodium: string;
  readonly cobalt: string;
}

const TOKENS = {
  ink: "--color-ink",
  slate: "--color-slate",
  sodium: "--color-sodium",
  cobalt: "--color-cobalt",
} as const;

/**
 * Resolves the palette from the document's computed style.
 *
 * Returns `null` on the server, and also if any token comes back empty — a
 * three.js `Color` given an empty string throws, so the caller renders the
 * static fallback instead of a broken canvas.
 */
export function readPalette(): Palette | null {
  if (typeof document === "undefined") return null;

  const computed = getComputedStyle(document.documentElement);
  const entries = Object.entries(TOKENS).map(
    ([key, custom]) => [key, computed.getPropertyValue(custom).trim()] as const,
  );

  if (entries.some(([, value]) => value === "")) return null;
  return Object.fromEntries(entries) as unknown as Palette;
}

/**
 * Whether this browser can give us a WebGL context at all.
 *
 * `docs/design.md` requires the hero to fall back to a static composition when
 * WebGL is unavailable, without logging a console error — so we ask before
 * mounting the canvas rather than letting the renderer fail. The probe context
 * is released immediately so it does not count against the browser's limit.
 */
export function hasWebGL(): boolean {
  if (typeof document === "undefined") return false;

  try {
    const probe = document.createElement("canvas");
    const gl =
      probe.getContext("webgl2") ??
      (probe.getContext("webgl") as WebGLRenderingContext | null);
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
