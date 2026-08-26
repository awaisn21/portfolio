"use client";

/**
 * The point field: one THREE.Points, one draw call.
 *
 * Geometry is built once per point count. `position` and `aScatter` are the
 * same BufferAttribute under two names — three needs `position` for the draw,
 * and the shader reads the scatter by its own name, so they share one buffer
 * rather than uploading it twice.
 *
 * The same 24,000 points carry three targets and are never destroyed or
 * recreated: `aScatter` (station 1's unstructured cloud), `aLattice` (station
 * 1 resolved) and `aStrata` (station 2, the lattice delaminated into four
 * layers). The vertex shader chains the two morphs.
 *
 * Everything that changes per frame is written through the material ref inside
 * `useFrame`, reading the scroll from `components/camera-rig.tsx`. Nothing
 * mutates in an effect, and this file owns no scroll binding of its own.
 *
 * Nothing here writes a colour down: `--paper` is read off the stylesheet and
 * handed to the shader as a vec3, so the cloud cannot drift off the palette.
 */

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { journey } from "@/components/camera-rig";
import fragmentShader from "@/shaders/point-field.frag.glsl";
import vertexShader from "@/shaders/point-field.vert.glsl";

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

/** The box the points start unstructured inside. */
const SCATTER = { x: 14, y: 8, z: 6 };

/** The lattice is as wide as the scatter box; its height follows the spacing. */
const LATTICE_WIDTH = SCATTER.x;

/** Read at an angle, so it is a table rather than a starfield. */
const TILT_X = THREE.MathUtils.degToRad(12);
const TILT_Y = THREE.MathUtils.degToRad(4);

/** On-screen size of a point, in CSS pixels at one world unit of depth. */
const POINT_SIZE = 30;

const ALPHA_SCATTER = 0.3;
const ALPHA_RESOLVED = 0.75;

/** The four strata, spread along z. Each keeps its own xy grid. */
const STRATA_COUNT = 4;
const STRATA_NEAR = -14;
const STRATA_FAR = -26;

/**
 * How much larger an out of focus point is drawn. Lower this toward 1.4 before
 * touching anything else if the hero reads mushy.
 */
const COC_GAIN = 2.2;

/** The largest a point may be drawn, in CSS pixels. The bokeh limit. */
const MAX_POINT_SIZE = 10;

/** How far scroll velocity spreads the field along the travel axis. */
const SMEAR = 1.1;

/** The pointer's reach, and how far it can shove a point: one grid cell. */
const REPEL_RADIUS = 1.6;

/**
 * The distance the camera has to sit back for the whole lattice to fit.
 *
 * `components/camera-rig.tsx` uses this as station 1, so the hero frames the
 * same way it did before the camera could move.
 */
export function heroDistance(
  columns: number,
  rows: number,
  aspect: number,
  fov: number,
): number {
  const halfFov = THREE.MathUtils.degToRad(fov) / 2;
  const fitHeight = latticeHeight(columns, rows) / 2 / Math.tan(halfFov);
  const fitWidth = LATTICE_WIDTH / 2 / (Math.tan(halfFov) * aspect);
  // On a narrow viewport, fitting the full width would push the camera so far
  // back the points vanish, so the lattice is allowed to run off the sides.
  return Math.min(Math.max(fitHeight, fitWidth), fitHeight * 1.5);
}

/* -------------------------------------------------------------------------- */
/* Geometry                                                                   */
/* -------------------------------------------------------------------------- */

function buildGeometry(columns: number, rows: number): THREE.BufferGeometry {
  const count = columns * rows;
  const scatter = new Float32Array(count * 3);
  const lattice = new Float32Array(count * 3);
  const strata = new Float32Array(count * 3);
  const delay = new Float32Array(count);
  const seed = new Float32Array(count);

  const spacing = LATTICE_WIDTH / (columns - 1);
  const halfWidth = LATTICE_WIDTH / 2;
  const halfHeight = (spacing * (rows - 1)) / 2;

  for (let i = 0; i < count; i += 1) {
    const column = i % columns;
    const row = Math.floor(i / columns);

    const x = column * spacing - halfWidth;
    const y = row * spacing - halfHeight;

    lattice[i * 3] = x;
    lattice[i * 3 + 1] = y;
    lattice[i * 3 + 2] = 0;

    // Which stratum this point belongs to, from its place in the grid. A 2x2
    // interleave rather than four contiguous blocks: every stratum then spans
    // the full extent at double spacing, so each layer is a coherent grid
    // rather than a quarter of one.
    const stratum = (column % 2) + 2 * (row % 2);
    strata[i * 3] = x;
    strata[i * 3 + 1] = y;
    strata[i * 3 + 2] =
      STRATA_NEAR + ((STRATA_FAR - STRATA_NEAR) * stratum) / (STRATA_COUNT - 1);

    scatter[i * 3] = (Math.random() - 0.5) * SCATTER.x;
    scatter[i * 3 + 1] = (Math.random() - 0.5) * SCATTER.y;
    scatter[i * 3 + 2] = (Math.random() - 0.5) * SCATTER.z;

    delay[i] = Math.random();
    seed[i] = Math.random();
  }

  const geometry = new THREE.BufferGeometry();
  const scatterAttribute = new THREE.BufferAttribute(scatter, 3);
  // One buffer, two names: `position` for three, `aScatter` for the shader.
  geometry.setAttribute("position", scatterAttribute);
  geometry.setAttribute("aScatter", scatterAttribute);
  geometry.setAttribute("aLattice", new THREE.BufferAttribute(lattice, 3));
  geometry.setAttribute("aStrata", new THREE.BufferAttribute(strata, 3));
  geometry.setAttribute("aDelay", new THREE.BufferAttribute(delay, 1));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));

  return geometry;
}

/** The lattice's height in world units, for the camera fit. */
function latticeHeight(columns: number, rows: number): number {
  return (LATTICE_WIDTH / (columns - 1)) * (rows - 1);
}

/* -------------------------------------------------------------------------- */
/* Palette                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * `--paper` as a triple the shader can write straight to the framebuffer. The
 * value is not converted: the shader bypasses three's colour management (it
 * writes gl_FragColor without the colorspace chunk), so the bytes that reach
 * the screen are the bytes in `app/globals.css`.
 */
function readPaper(): THREE.Vector3 | null {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue("--paper")
    .trim();
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(raw);
  if (!hex) return null;
  return new THREE.Vector3(
    parseInt(hex[1], 16) / 255,
    parseInt(hex[2], 16) / 255,
    parseInt(hex[3], 16) / 255,
  );
}

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function PointField({
  columns,
  rows,
  reduced,
  smear,
  repel,
}: {
  columns: number;
  rows: number;
  reduced: boolean;
  /** Motion blur from scroll velocity. Off under 768px. */
  smear: boolean;
  /** Pointer repulsion. Off under 768px. */
  repel: boolean;
}) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  /** Own clock: three's is deprecated in r185, and this one stops when the
      render loop does rather than running on through a paused hero. */
  const elapsed = useRef(0);

  const paper = useMemo(() => readPaper(), []);
  const geometry = useMemo(() => buildGeometry(columns, rows), [columns, rows]);

  const uniforms = useMemo(
    () => ({
      uProgress: { value: reduced ? 1 : 0 },
      uDelaminate: { value: 0 },
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uSize: { value: POINT_SIZE },
      uColor: { value: paper ?? new THREE.Vector3(1, 1, 1) },
      // Reduced motion never leaves the resolved state, so it starts there.
      uAlphaScatter: { value: reduced ? ALPHA_RESOLVED : ALPHA_SCATTER },
      uAlphaResolved: { value: ALPHA_RESOLVED },
      uDepthRange: { value: new THREE.Vector2(0, 1) },
      uFocalZ: { value: -12 },
      uCoc: { value: COC_GAIN },
      uMaxSize: { value: MAX_POINT_SIZE },
      uVelocity: { value: 0 },
      uSmear: { value: smear ? SMEAR : 0 },
      uPointer: { value: new THREE.Vector3(0, 0, -1000) },
      uRepelRadius: { value: REPEL_RADIUS },
      // About one grid cell of displacement, and none at all on a touch
      // screen, where there is no pointer to repel from.
      uRepelStrength: {
        value: repel ? LATTICE_WIDTH / (columns - 1) : 0,
      },
    }),
    [paper, reduced, smear, repel, columns],
  );

  /* --- Teardown. R3F does not own what it was handed. --------------------- */

  useEffect(() => {
    const disposable = geometry;
    return () => disposable.dispose();
  }, [geometry]);

  /* --- Frame ------------------------------------------------------------- */

  useFrame((state, delta) => {
    const material = materialRef.current;
    if (!material) return;
    const uniforms = material.uniforms;

    // The camera belongs to components/camera-rig.tsx; this reads it.
    const focus = journey.focusDistance;
    uniforms.uPixelRatio.value = state.gl.getPixelRatio();
    uniforms.uFocalZ.value = -focus;
    uniforms.uDepthRange.value.set(focus - SCATTER.z / 2, focus + SCATTER.z / 2);
    uniforms.uDelaminate.value = journey.delaminate;

    if (reduced) {
      uniforms.uProgress.value = 1;
      uniforms.uVelocity.value = 0;
      return;
    }

    elapsed.current += delta;
    uniforms.uTime.value = elapsed.current;
    uniforms.uProgress.value = journey.resolve;
    uniforms.uVelocity.value = journey.velocity;
    uniforms.uPointer.value.copy(journey.pointer);
  });

  // Without --paper there is no colour to draw in, and inventing one is worse
  // than drawing nothing: the hero reads perfectly without the cloud.
  if (!paper) return null;

  return (
    <points
      geometry={geometry}
      rotation={[TILT_X, TILT_Y, 0]}
      frustumCulled={false}
      raycast={() => null}
    >
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        depthTest={false}
        blending={THREE.NormalBlending}
      />
    </points>
  );
}
