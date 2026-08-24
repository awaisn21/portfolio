"use client";

/**
 * The aperture's shell.
 *
 * `components/aperture-scene.tsx` draws the signature element with WebGL. This
 * file decides whether that is safe to do, and owns the fallback that
 * `docs/design.md` requires: "If WebGL is unavailable, the hero falls back to
 * the open, static composition. A missing canvas must not produce a console
 * error."
 *
 * So the browser is asked for a context *before* the renderer is mounted, the
 * scene is imported only on the client, and an error boundary catches a later
 * context loss rather than letting it reach the console as an unhandled error.
 */

import { Component, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import type { MotionValue } from "motion/react";
import { hasWebGL, readPalette, type Palette } from "@/lib/palette";
import { useReducedMotionSafe } from "@/lib/motion";

const ApertureScene = dynamic(() => import("@/components/aperture-scene"), {
  ssr: false,
});

/**
 * The open aperture as flat CSS: the key light at rest behind a set of rails.
 *
 * Every colour here is a token reference, so this stays in step with
 * `docs/design.md` the same way the WebGL scene does.
 */
const STATIC_LAYERS = [
  // The rails the slats settle into, drawn over the light.
  "repeating-linear-gradient(90deg, transparent 0 calc(100% / 18 - 1px), var(--color-hairline) calc(100% / 18 - 1px) calc(100% / 18))",
  // The key light, flooding forward.
  "radial-gradient(58% 46% at 50% 55%, color-mix(in oklab, var(--color-sodium) 58%, transparent) 0%, color-mix(in oklab, var(--color-sodium) 10%, transparent) 48%, transparent 74%)",
].join(", ");

function StaticAperture() {
  return <div className="absolute inset-0" style={{ background: STATIC_LAYERS }} />;
}

/**
 * Catches a renderer failure — a lost context, a driver that accepts
 * `getContext` and then dies — and shows the static composition instead.
 */
class SceneBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** `docs/design.md` thins the slat array below 768px. */
const COMPACT_QUERY = "(max-width: 767px)";

function subscribeCompact(onChange: () => void) {
  const query = window.matchMedia(COMPACT_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useCompact(): boolean {
  return useSyncExternalStore(
    subscribeCompact,
    () => window.matchMedia(COMPACT_QUERY).matches,
    // The server cannot know the viewport; the full array is the safe guess,
    // and the real answer arrives on the first client render.
    () => false,
  );
}

type Mode =
  /** The server render, and hydration. Renders the bare page base. */
  | { kind: "pending" }
  | { kind: "webgl"; palette: Palette }
  | { kind: "static" };

const PENDING: Mode = { kind: "pending" };

/**
 * The capability probe, run once per page load and cached.
 *
 * It is read through `useSyncExternalStore` rather than an effect: the answer
 * is a fact about the browser, not React state, and the store's server
 * snapshot gives us a clean two-pass render — bare base first, then the canvas
 * or the static composition — with no hydration mismatch.
 */
let probed: Mode | null = null;

function clientMode(): Mode {
  if (!probed) {
    const palette = hasWebGL() ? readPalette() : null;
    probed = palette ? { kind: "webgl", palette } : { kind: "static" };
  }
  return probed;
}

function useApertureMode(): Mode {
  return useSyncExternalStore(
    // The probe never changes after the page loads, so there is nothing to
    // subscribe to; the store exists for its server/client snapshot split.
    () => () => {},
    clientMode,
    () => PENDING,
  );
}

export interface ApertureProps {
  /** Smoothed hero scroll progress, 0 at the top to 1 when the hero is done. */
  progress: MotionValue<number>;
}

export default function Aperture({ progress }: ApertureProps) {
  const { reduced } = useReducedMotionSafe();
  const compact = useCompact();
  const mode = useApertureMode();

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
      {mode.kind === "webgl" && (
        <SceneBoundary fallback={<StaticAperture />}>
          <ApertureScene
            progress={progress}
            palette={mode.palette}
            reduced={reduced}
            compact={compact}
          />
        </SceneBoundary>
      )}
      {mode.kind === "static" && <StaticAperture />}
    </div>
  );
}
