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
 * 1 resolved), `aStrata` (station 2, the lattice delaminated into four layers)
 * and `aRing` (station 3, a thin shell around the work ring). The vertex shader
 * chains the morphs.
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
import { journey, WORK_STATION_Z } from "@/components/camera-rig";
import fragmentShader from "@/shaders/point-field.frag.glsl";
import vertexShader from "@/shaders/point-field.vert.glsl";

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

/** The box the points start unstructured inside. */
const SCATTER = { x: 14, y: 8, z: 6 };

/**
 * How much denser the scatter is at the lit edge of the box than at the far
 * one.
 *
 * The dust belongs to the light, so there is more of it in and around the beam
 * and less at the far left of the frame. Done here, in the buffer, rather than
 * by fading alpha per frame: a particle either exists or it does not.
 */
const SCATTER_BIAS = 3;

/**
 * A position across the scatter box, from a distribution that is `SCATTER_BIAS`
 * times denser at the right edge than the left.
 *
 * The density is linear in t, so the cumulative distribution is a quadratic
 * and inverting it is exact. Sampling it rather than layering two uniform
 * regions is what keeps the gradient smooth: no banding, no seam.
 */
function biasedAcross(): number {
  const k = SCATTER_BIAS - 1;
  const u = Math.random();
  const t = k === 0 ? u : (-1 + Math.sqrt(1 + 2 * k * u * (1 + k / 2))) / k;
  return (t - 0.5) * SCATTER.x;
}

/** The lattice is as wide as the scatter box; its height follows the spacing. */
const LATTICE_WIDTH = SCATTER.x;

/** Read at an angle, so it is a table rather than a starfield. */
const TILT_X = THREE.MathUtils.degToRad(12);
const TILT_Y = THREE.MathUtils.degToRad(4);

/** On-screen size of a point, in CSS pixels at one world unit of depth. */
const POINT_SIZE = 30;

/**
 * How far inside the height fit the camera sits on a portrait viewport. Under
 * 1 the lattice is slightly larger than the frame, so its edges — which fade
 * rather than stop — are pushed off screen and the field reads as full-bleed.
 */
const PORTRAIT_OVERFILL = 0.92;

const ALPHA_SCATTER = 0.3;
const ALPHA_RESOLVED = 0.75;

/** The four strata, spread along z. Each keeps its own xy grid. */
const STRATA_COUNT = 4;
const STRATA_NEAR = -14;
const STRATA_FAR = -26;

/**
 * The shell the points gather into around the work ring: a tunnel down the
 * camera's own axis. The radius is outside the centre plane's bounds by
 * construction — the plane's half diagonal is about 3.85 — so the shell can
 * never cross the face the reader is looking at.
 */
const SHELL_RADIUS = 5.6;

/**
 * How far a shell point may sit off the nominal radius, as a fraction of it.
 *
 * Without this the gathered shell is a perfectly even dot grid, which is a
 * printed halftone rather than a field with depth, and this design avoids
 * regular dot grids on purpose. The jitter is radial, so the shell still
 * clears the centre plane's bounds at its innermost.
 */
const SHELL_JITTER = 0.2;
/** Read inside `buildGeometry`, not here: `WORK_STATION_Z` lives on the other
    side of an import cycle and is not readable at module scope. */
const SHELL_NEAR_OFFSET = -3;
const SHELL_FAR_OFFSET = -23;

/**
 * How much larger an out of focus point is drawn. Lower this toward 1.4 before
 * touching anything else if the hero reads mushy.
 */
const COC_GAIN = 2.2;

/** The largest a point may be drawn, in CSS pixels. The bokeh limit. */
const MAX_POINT_SIZE = 10;

/**
 * How far in front of the camera the converged plane sits, and how much wider
 * than the frame it is built.
 *
 * The plane is a unit grid in the buffer and is sized per frame from the
 * camera's own aspect, so it fills the frame at 375 and at 1440 alike rather
 * than over-filling one and falling short on the other.
 */
const CONVERGE_AHEAD = 5;
const CONVERGE_OVERFILL = 1.06;

/**
 * How far a converged point may sit off its cell, as a fraction of the cell.
 *
 * The plane has to read as a surface, not as a printed halftone, and this
 * design avoids regular dot grids on purpose. Small enough that the grid still
 * closes: at this jitter the gaps a point leaves are covered by its neighbours.
 */
const CONVERGE_JITTER = 0.3;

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

  // Portrait. The lattice is half again as wide as it is tall, and the frame
  // is the other way round, so fitting the width sits the camera roughly
  // three times further back than fitting the height does — the field ends up
  // a band floating in the middle of the screen with dead space above and
  // below. Fit the height instead, a little inside it so the tilt and the
  // edge falloff still reach the top and bottom, and let the lattice run off
  // the sides, which is what it is designed to do.
  if (aspect < 1) return fitHeight * PORTRAIT_OVERFILL;

  // On a narrow landscape viewport, fitting the full width would push the
  // camera so far back the points vanish, so the lattice runs off the sides.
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
  const ring = new Float32Array(count * 3);
  const converge = new Float32Array(count * 2);
  const delay = new Float32Array(count);
  const seed = new Float32Array(count);

  const spacing = LATTICE_WIDTH / (columns - 1);
  const halfWidth = LATTICE_WIDTH / 2;
  const halfHeight = (spacing * (rows - 1)) / 2;

  // The whole object is tilted (TILT_X, TILT_Y) so the lattice reads at an
  // angle. The shell is not: it is a tunnel down the camera's axis. Baking the
  // inverse of that tilt into `aRing` lets the object keep its rotation while
  // the shell still lands square in world space.
  const shellNear = WORK_STATION_Z + SHELL_NEAR_OFFSET;
  const shellFar = WORK_STATION_Z + SHELL_FAR_OFFSET;

  const upright = new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(TILT_X, TILT_Y, 0))
    .invert();
  const point = new THREE.Vector3();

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

    scatter[i * 3] = biasedAcross();
    scatter[i * 3 + 1] = (Math.random() - 0.5) * SCATTER.y;
    scatter[i * 3 + 2] = (Math.random() - 0.5) * SCATTER.z;

    // The shell: one full turn per row of the grid, marching down z. Columns
    // become the angle and rows the depth, so it stays a coherent grid.
    const angle =
      ((column + (Math.random() - 0.5) * 0.7) / columns) * Math.PI * 2;
    const radius = SHELL_RADIUS * (1 + (Math.random() - 0.5) * 2 * SHELL_JITTER);
    const along = (row + (Math.random() - 0.5) * 0.8) / (rows - 1);
    point.set(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      shellNear + (shellFar - shellNear) * along,
    );
    point.applyMatrix4(upright);
    ring[i * 3] = point.x;
    ring[i * 3 + 1] = point.y;
    ring[i * 3 + 2] = point.z;

    // The convergence: the same grid, as a unit square. It is sized and
    // placed in the shader, because the frame it has to fill is not known
    // until there is a camera and a viewport.
    converge[i * 2] =
      (column + (Math.random() - 0.5) * 2 * CONVERGE_JITTER) / (columns - 1) -
      0.5;
    converge[i * 2 + 1] =
      (row + (Math.random() - 0.5) * 2 * CONVERGE_JITTER) / (rows - 1) - 0.5;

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
  geometry.setAttribute("aRing", new THREE.BufferAttribute(ring, 3));
  geometry.setAttribute("aConverge", new THREE.BufferAttribute(converge, 2));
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

/** `--lamp`, read from the stylesheet like `--paper` is. */
function readLamp(): THREE.Vector3 | null {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue("--lamp")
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
      uGather: { value: 0 },
      uBand: { value: 0 },
      uConverge: { value: 0 },
      uConvergeSize: { value: new THREE.Vector2(1, 1) },
      uConvergeZ: { value: -64 },
      uConvergeSizeGain: { value: 0 },
      // The inverse of the object's own tilt, so the converged plane lands
      // face-on to the camera while the field keeps its rotation.
      uUpright: {
        value: new THREE.Matrix3().setFromMatrix4(
          new THREE.Matrix4()
            .makeRotationFromEuler(new THREE.Euler(TILT_X, TILT_Y, 0))
            .invert(),
        ),
      },
      uCard: { value: new THREE.Vector4(0, 0, 0, 0) },
      uCardHalf: { value: journey.ringHalf.clone() },
      uLamp: { value: new THREE.Vector4(0, 0, 0, 0) },
      uLampColour: { value: readLamp() ?? new THREE.Vector3(1, 1, 1) },
      uLampFalloff: { value: journey.lampFalloff },
      uLampTint: { value: journey.lampTint },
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
    // Gathered, the field is a tunnel twenty units deep rather than a slab six
    // deep, so the far bound opens with it: otherwise everything past the
    // focal plane sits at one flat alpha and reads as a printed halftone.
    uniforms.uDepthRange.value.set(
      focus - SCATTER.z / 2,
      focus + SCATTER.z / 2 + journey.gather * 16,
    );
    uniforms.uDelaminate.value = journey.delaminate;
    uniforms.uGather.value = journey.gather;
    uniforms.uBand.value = journey.band;
    uniforms.uCard.value.set(
      journey.ringCentre.x,
      journey.ringCentre.y,
      journey.ringCentre.z,
      journey.gather > 0.01 ? 1 : 0,
    );
    uniforms.uCardHalf.value.copy(journey.ringHalf);
    uniforms.uLamp.value.set(
      journey.lampPosition.x,
      journey.lampPosition.y,
      journey.lampPosition.z,
      journey.lamp,
    );
    uniforms.uLampFalloff.value = journey.lampFalloff;
    uniforms.uLampTint.value = journey.lampTint;

    /* --- Station 4 ------------------------------------------------------- */

    const converge = journey.converge;
    uniforms.uConverge.value = converge;
    if (converge > 0) {
      const camera = state.camera as THREE.PerspectiveCamera;
      const height =
        2 * CONVERGE_AHEAD * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      uniforms.uConvergeSize.value.set(
        height * camera.aspect * CONVERGE_OVERFILL,
        height * CONVERGE_OVERFILL,
      );
      uniforms.uConvergeZ.value = camera.position.z - CONVERGE_AHEAD;

      // The growth that closes the gaps, measured rather than guessed: with
      // `count` points spread over the frame, the spacing between two of them
      // is the square root of the area each one owns. A point drawn at that
      // width touches its neighbours and the plane reads as a surface.
      const area = (state.size.width * state.size.height) / (columns * rows);
      const spacing = Math.sqrt(area);
      const drawn = POINT_SIZE / CONVERGE_AHEAD;
      uniforms.uConvergeSizeGain.value = Math.max(0, spacing / drawn - 1);
    }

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
