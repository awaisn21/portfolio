"use client";

/**
 * The aperture — the signature element from `docs/design.md`.
 *
 * A shallow array of thin vertical slats spans the hero, nearly shut when you
 * land. A warm `--color-sodium` key light sits behind them, so at rest all you
 * see is thin bars of light between near-black blades, with a `--color-cobalt`
 * rim catching their far edges. Scrolling the hero rotates them open in a
 * staggered sweep from the centre outward and the light floods forward; they
 * settle edge-on rather than disappearing.
 *
 * This module is loaded only after the browser has been checked for WebGL —
 * see `components/aperture.tsx`, which owns the fallback.
 *
 * Nothing here invents a colour: the palette arrives as resolved CSS custom
 * properties (`lib/palette.ts`) and the scroll timing arrives as a spring
 * already configured in `lib/motion.ts`. The numbers below are geometry.
 */

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import type { Palette } from "@/lib/palette";

/* -------------------------------------------------------------------------- */
/* Geometry                                                                   */
/* -------------------------------------------------------------------------- */

/** Slat counts. `docs/design.md`: ~18, dropping to ~10 below 768px. */
const SLATS_FULL = 18;
const SLATS_COMPACT = 10;

/** Slat thickness in world units. The geometry flattens on small screens. */
const DEPTH_FULL = 0.055;
const DEPTH_COMPACT = 0.035;

/** How much of its own column a slat fills. The remainder is the bar of light. */
const SLAT_FILL = 0.94;

/** Slats overhang the frame vertically so a rotated edge never shows its end. */
const SLAT_OVERHANG = 1.35;

/** Nearly shut: a few degrees off facing the camera. */
const ANGLE_CLOSED = 0.07;
/** Fully open: edge-on, standing as vertical rails. */
const ANGLE_OPEN = 1.53;

/**
 * Share of the scroll that the centre-to-edge stagger consumes. The outermost
 * slat starts opening this far into the scroll; every slat still finishes at 1.
 */
const STAGGER_SPAN = 0.34;

const CAMERA_Z = 4.2;
const CAMERA_FOV = 42;
/** Depth of the light source behind the slats. */
const LIGHT_Z = -1.6;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/* -------------------------------------------------------------------------- */
/* The key light                                                              */
/* -------------------------------------------------------------------------- */

/**
 * The falloff of the key light, drawn once into a texture.
 *
 * `docs/design.md` allows exactly one gradient on the site — this one — and
 * both of its stops come from the palette, so the rule that no component
 * invents a colour still holds.
 */
function makeLightTexture(palette: Palette): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const cx = 128;
  const cy = 141;
  ctx.fillStyle = palette.ink;
  ctx.fillRect(0, 0, 256, 256);

  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 158);
  glow.addColorStop(0, palette.sodium);
  glow.addColorStop(0.06, palette.sodium);
  glow.addColorStop(1, palette.ink);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function KeyLightPlane({ palette }: { palette: Palette }) {
  const { viewport } = useThree();
  const texture = useMemo(() => makeLightTexture(palette), [palette]);

  useEffect(() => () => texture?.dispose(), [texture]);

  if (!texture) return null;

  return (
    <mesh position={[0, 0, LIGHT_Z]}>
      <planeGeometry args={[viewport.width * 2.6, viewport.height * 2.6]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  );
}

/* -------------------------------------------------------------------------- */
/* The slats                                                                  */
/* -------------------------------------------------------------------------- */

interface SlatsProps {
  palette: Palette;
  /** Smoothed hero scroll progress, 0 at the top to 1 when the hero is done. */
  progress: MotionValue<number>;
  /** True when the user prefers reduced motion: render open and never tick. */
  reduced: boolean;
  count: number;
  depth: number;
}

function Slats({ palette, progress, reduced, count, depth }: SlatsProps) {
  const { viewport } = useThree();
  const meshes = useRef<(THREE.Mesh | null)[]>([]);

  const layout = useMemo(() => {
    const pitch = viewport.width / count;
    const half = (count - 1) / 2;

    return Array.from({ length: count }, (_, i) => ({
      x: -viewport.width / 2 + pitch * (i + 0.5),
      /** 0 at the centre of the array, 1 at either edge. */
      fromCentre: half === 0 ? 0 : Math.abs(i - half) / half,
      /** The two halves swing apart, so the array reads as a door opening. */
      direction: i < count / 2 ? -1 : 1,
    }));
  }, [viewport.width, count]);

  const slatWidth = (viewport.width / count) * SLAT_FILL;
  const slatHeight = viewport.height * SLAT_OVERHANG;

  useFrame(() => {
    if (reduced) return;

    const p = clamp01(progress.get());
    for (let i = 0; i < layout.length; i += 1) {
      const mesh = meshes.current[i];
      if (!mesh) continue;

      const { fromCentre, direction } = layout[i];
      const local = clamp01(
        (p - fromCentre * STAGGER_SPAN) / (1 - STAGGER_SPAN),
      );
      mesh.rotation.y =
        direction * (ANGLE_CLOSED + (ANGLE_OPEN - ANGLE_CLOSED) * local);
    }
  });

  return (
    <group>
      {layout.map((slat, i) => (
        <mesh
          key={slat.x}
          ref={(node) => {
            meshes.current[i] = node;
          }}
          position={[slat.x, 0, 0]}
          rotation={[
            0,
            slat.direction * (reduced ? ANGLE_OPEN : ANGLE_CLOSED),
            0,
          ]}
        >
          <boxGeometry args={[slatWidth, slatHeight, depth]} />
          <meshStandardMaterial
            color={palette.ink}
            roughness={0.5}
            metalness={0.2}
          />
        </mesh>
      ))}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* The scene                                                                  */
/* -------------------------------------------------------------------------- */

export interface ApertureSceneProps {
  progress: MotionValue<number>;
  palette: Palette;
  reduced: boolean;
  /** Below 768px: fewer slats, flatter geometry. */
  compact: boolean;
}

export default function ApertureScene({
  progress,
  palette,
  reduced,
  compact,
}: ApertureSceneProps) {
  return (
    <Canvas
      aria-hidden="true"
      // Under reduced motion the slats are already open and never move, so the
      // renderer draws one frame and then stops rather than running a loop.
      frameloop={reduced ? "demand" : "always"}
      dpr={[1, 1.75]}
      flat
      camera={{ fov: CAMERA_FOV, position: [0, 0, CAMERA_Z], near: 0.1, far: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ pointerEvents: "none" }}
    >
      {/* A dark, even fill so the front of a blade is near-black, not black. */}
      <ambientLight color={palette.slate} intensity={1.8} />
      {/* The key light: warm, behind the slats, flooding forward as they open. */}
      <pointLight
        position={[0, 0, LIGHT_Z]}
        color={palette.sodium}
        intensity={7}
        distance={20}
        decay={1.6}
      />
      {/* The rim light: cool, far side, catching the edges of the geometry. */}
      <directionalLight
        position={[-7, 0.5, -0.6]}
        color={palette.cobalt}
        intensity={1.1}
      />
      <KeyLightPlane palette={palette} />
      <Slats
        palette={palette}
        progress={progress}
        reduced={reduced}
        count={compact ? SLATS_COMPACT : SLATS_FULL}
        depth={compact ? DEPTH_COMPACT : DEPTH_FULL}
      />
    </Canvas>
  );
}
