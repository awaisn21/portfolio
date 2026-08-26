"use client";

/**
 * The WebGL stage behind the hero type.
 *
 * Loaded through `next/dynamic` with `ssr: false` from `components/hero.tsx`,
 * so nothing in three or R3F is touched during the server render.
 *
 * Three things decide how it runs, all read from the browser rather than
 * assumed: whether WebGL exists at all, whether the viewport is compact, and
 * whether the reader asked for less motion. If WebGL is missing the component
 * renders nothing — the hero is fully legible without it, and a failed canvas
 * would be a console error on someone's first visit.
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import PointField from "@/components/point-field";

/** 200 x 120 = 24,000 points. */
const FULL = { columns: 200, rows: 120 };
/** 120 x 75 = 9,000, under 768px. */
const COMPACT = { columns: 120, rows: 75 };

const COMPACT_QUERY = "(max-width: 767px)";
const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function supportsWebGL(): boolean {
  try {
    const probe = document.createElement("canvas");
    return Boolean(
      probe.getContext("webgl2") ??
        probe.getContext("webgl") ??
        probe.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
}

/**
 * A media query as a subscription rather than effect-then-setState, so the
 * first client render already has the right answer instead of one frame of the
 * wrong one.
 */
function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

type Frameloop = "always" | "demand" | "never";

/**
 * Applies the render mode from inside the Canvas.
 *
 * The `frameloop` prop alone is not enough: R3F only reads it when the root is
 * configured. Setting it here as well means the switch reaches the loop the
 * moment the hero leaves the viewport, and the prop keeps the two in agreement
 * whenever R3F does reconfigure the root.
 */
function FrameloopGate({ mode }: { mode: Frameloop }) {
  const setFrameloop = useThree((state) => state.setFrameloop);

  useEffect(() => {
    setFrameloop(mode);
  }, [mode, setFrameloop]);

  return null;
}

export default function HeroCanvas() {
  // `ssr: false` means this only ever runs in a browser, so the probe can
  // happen during the first render rather than a frame later.
  const [ready] = useState(supportsWebGL);
  const [onScreen, setOnScreen] = useState(true);
  const compact = useMediaQuery(COMPACT_QUERY);
  const reduced = useMediaQuery(REDUCED_QUERY);

  // Stop rendering once the hero has left the viewport: there is nothing to
  // see, and the frames cost the rest of the page its budget.
  useEffect(() => {
    const hero = document.querySelector(".hero");
    if (!hero) return;
    const observer = new IntersectionObserver(
      ([entry]) => setOnScreen(entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  if (!ready) return null;

  // Reduced motion renders the resolved lattice once and then never again.
  const mode: Frameloop = reduced ? "demand" : onScreen ? "always" : "never";

  const grid = compact ? COMPACT : FULL;

  return (
    <Canvas
      frameloop={mode}
      dpr={compact ? [1, 1.5] : [1, 2]}
      gl={{
        antialias: false,
        powerPreference: "high-performance",
        // The page background is --ink; the canvas only adds points to it.
        alpha: true,
      }}
      camera={{ fov: 45, near: 0.1, far: 100, position: [0, 0, 12] }}
      // The type above is the page; the cloud never intercepts a pointer.
      style={{ pointerEvents: "none" }}
    >
      <FrameloopGate mode={mode} />
      <PointField columns={grid.columns} rows={grid.rows} reduced={reduced} />
    </Canvas>
  );
}
