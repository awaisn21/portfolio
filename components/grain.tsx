"use client";

/**
 * Film grain.
 *
 * A 128x128 monochrome noise tile, regenerated a dozen times a second and
 * repeated across the viewport. It is the only thing on the page that is not
 * `--ink` or `--paper`, and it is not really an exception: every pixel is
 * equal across r, g and b, so it shifts luminance and never hue.
 *
 * `overlay` at 0.055 is deliberately near the floor of what is visible. It has
 * to sit under the AA contrast bar with the type and the cloud both active,
 * which `tests/site.spec.ts` measures rather than assumes.
 */

import { useEffect, useRef } from "react";

/** The tile. Small enough to regenerate cheaply, large enough not to read as a pattern. */
const TILE = 128;

/** Roughly 12fps. Film grain does not run at 60. */
const INTERVAL = 83;

function drawNoise(tile: HTMLCanvasElement) {
  const context = tile.getContext("2d");
  if (!context) return;
  const image = context.createImageData(TILE, TILE);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    // One value for all three channels: the grain is monochrome by
    // construction, not by convention.
    const value = (Math.random() * 255) | 0;
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
}

export default function Grain() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const tile = document.createElement("canvas");
    tile.width = TILE;
    tile.height = TILE;

    let width = 0;
    let height = 0;

    const paint = () => {
      drawNoise(tile);
      const pattern = context.createPattern(tile, "repeat");
      if (!pattern) return;
      context.fillStyle = pattern;
      context.fillRect(0, 0, width, height);
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      paint();
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });

    // Reduced motion gets the grain, but as one static frame.
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = still ? undefined : window.setInterval(paint, INTERVAL);

    return () => {
      if (timer !== undefined) window.clearInterval(timer);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="grain" aria-hidden="true" />;
}
