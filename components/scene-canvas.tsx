"use client";

/**
 * The scene: one canvas, fixed to the viewport, alive for the whole visit.
 *
 * It is mounted once in `app/page.tsx` at z-index 0 and never unmounts, so the
 * camera can travel the length of the document without the WebGL context being
 * torn down and rebuilt at every section boundary.
 *
 * The page's content is not in here. It stays real DOM above the canvas at
 * z-index 10, so screen readers and crawlers read a normal page and Lenis and
 * GSAP stay the scroll authority. Nothing in this scene drives scroll; the
 * camera only reads it.
 *
 * Three things decide how it runs, all read from the browser rather than
 * assumed: whether WebGL exists at all, whether the viewport is compact, and
 * whether the reader asked for less motion. If WebGL is missing the component
 * renders nothing — the page is fully legible without it, and a failed canvas
 * would be a console error on someone's first visit.
 */

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import CameraRig from "@/components/camera-rig";
// import HeroLamp from "@/components/hero-lamp";
import HeroMars from "@/components/hero-mars";
import PointField from "@/components/point-field";
import WorkRing from "@/components/work-ring";

/**
 * 160 x 90 = 14,400 points, about 60% of the 24,000 this started at.
 *
 * Fewer points, and the ones that remain are weighted toward the light: see
 * `components/point-field.tsx`. The lattice, the strata, the shell and the
 * convergence are all still generated from these same points, so every
 * section below the hero is built from the same buffer it always was.
 */
const FULL = { columns: 160, rows: 90 };
/** 96 x 56 = 5,376, under 768px. */
const COMPACT = { columns: 96, rows: 56 };

const COMPACT_QUERY = "(max-width: 767px)";
const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

let webglSupport: boolean | null = null;

function supportsWebGL(): boolean {
  if (webglSupport !== null) return webglSupport;
  try {
    const probe = document.createElement("canvas");
    webglSupport = Boolean(
      probe.getContext("webgl2") ??
        probe.getContext("webgl") ??
        probe.getContext("experimental-webgl"),
    );
  } catch {
    webglSupport = false;
  }
  return webglSupport;
}

const noop = () => () => {};

/**
 * WebGL support as a subscription with a `false` server snapshot.
 *
 * This is how nothing WebGL reaches the server render: the server, and the
 * first hydrating render, both get `false` and paint no canvas at all. React
 * then re-renders with the browser's answer, which is what
 * `getServerSnapshot` exists for, so there is no hydration mismatch.
 */
function useWebGL(): boolean {
  return useSyncExternalStore(noop, supportsWebGL, () => false);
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
 * moment the mode changes, and the prop keeps the two in agreement whenever
 * R3F does reconfigure the root.
 */
function FrameloopGate({ mode }: { mode: Frameloop }) {
  const setFrameloop = useThree((state) => state.setFrameloop);

  useEffect(() => {
    setFrameloop(mode);
  }, [mode, setFrameloop]);

  return null;
}

/**
 * Under reduced motion the scene is redrawn only when the reader arrives at a
 * different station, never continuously.
 */
function StationRedraw({ active }: { active: boolean }) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (!active) return;
    let last = -1;
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const here = max > 0 ? window.scrollY / max : 0;
      const station = Math.min(3, Math.floor(here * 4 + 0.0001));
      if (station === last) return;
      last = station;
      invalidate();
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [active, invalidate]);

  return null;
}

export default function SceneCanvas({ lost = false }: { lost?: boolean }) {
  const ready = useWebGL();
  const compact = useMediaQuery(COMPACT_QUERY);
  const reduced = useMediaQuery(REDUCED_QUERY);

  if (!ready) return null;

  const grid = compact ? COMPACT : FULL;
  // Reduced motion draws a station and stops; otherwise the loop runs, because
  // the camera is moving for the whole document rather than one section of it.
  const mode: Frameloop = reduced ? "demand" : "always";

  return (
    <div className="scene-canvas" aria-hidden="true">
      <Canvas
        frameloop={mode}
        dpr={compact ? [1, 1.5] : [1, 2]}
        gl={{
          antialias: false,
          powerPreference: "high-performance",
          // The page background is --ink; the canvas only adds points to it.
          alpha: true,
        }}
        camera={{ fov: 45, near: 0.1, far: 200, position: [0, 0, 12] }}
      >
        <FrameloopGate mode={mode} />
        <StationRedraw active={reduced} />
        {/* The rig is mounted first so it writes the journey before the field
            reads it in the same frame. */}
        <CameraRig
          columns={grid.columns}
          rows={grid.rows}
          reduced={reduced}
          drift={!compact}
          lost={lost}
        />
        {/* The one warm source, and the one place colour exists outside the
            project planes. It is mounted before the field so the field reads
            its position on the same frame it is written. */}
        {/* <HeroLamp /> */}
        {lost ? null : (
          <HeroMars
            columns={grid.columns}
            rows={grid.rows}
            compact={compact}
            reduced={reduced}
          />
        )}
        <PointField
          columns={grid.columns}
          rows={grid.rows}
          reduced={reduced}
          smear={!compact}
          repel={!compact}
        />
        {/* Under 768px, and under reduced motion, the work section is a plain
            stacked list in the DOM instead: no ring, no meshes to load. */}
        {compact || reduced || lost ? null : <WorkRing reduced={reduced} />}
      </Canvas>
    </div>
  );
}
