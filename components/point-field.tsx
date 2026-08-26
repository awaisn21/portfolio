"use client";

/**
 * The point field: one THREE.Points, one draw call.
 *
 * Geometry is built once per point count. `position` and `aScatter` are the
 * same BufferAttribute under two names — three needs `position` for the draw,
 * and the shader reads the scatter by its own name, so they share one buffer
 * rather than uploading it twice.
 *
 * Everything that changes per frame is written through the material ref inside
 * `useFrame`: the uniforms, the camera distance and the pointer drift. Nothing
 * mutates in an effect, so there is one place to look for per-frame state.
 *
 * Nothing here writes a colour down: `--paper` is read off the stylesheet and
 * handed to the shader as a vec3, so the cloud cannot drift off the palette.
 */

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { gsap } from "@/lib/gsap";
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

/** How far the camera leans toward the pointer. A few degrees at this depth. */
const DRIFT = 0.55;
const DRIFT_DAMPING = 1.8;

/* -------------------------------------------------------------------------- */
/* Geometry                                                                   */
/* -------------------------------------------------------------------------- */

function buildGeometry(columns: number, rows: number): THREE.BufferGeometry {
  const count = columns * rows;
  const scatter = new Float32Array(count * 3);
  const lattice = new Float32Array(count * 3);
  const delay = new Float32Array(count);
  const seed = new Float32Array(count);

  const spacing = LATTICE_WIDTH / (columns - 1);
  const halfWidth = LATTICE_WIDTH / 2;
  const halfHeight = (spacing * (rows - 1)) / 2;

  for (let i = 0; i < count; i += 1) {
    const column = i % columns;
    const row = Math.floor(i / columns);

    lattice[i * 3] = column * spacing - halfWidth;
    lattice[i * 3 + 1] = row * spacing - halfHeight;
    lattice[i * 3 + 2] = 0;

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
}: {
  columns: number;
  rows: number;
  reduced: boolean;
}) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const pointer = useRef({ x: 0, y: 0 });
  /** Written by the scrubbed ScrollTrigger, read on the next frame. */
  const progress = useRef({ value: reduced ? 1 : 0 });
  /** Own clock: three's is deprecated in r185, and this one stops when the
      render loop does rather than running on through a paused hero. */
  const elapsed = useRef(0);

  const paper = useMemo(() => readPaper(), []);
  const geometry = useMemo(() => buildGeometry(columns, rows), [columns, rows]);
  const height = useMemo(() => latticeHeight(columns, rows), [columns, rows]);

  const uniforms = useMemo(
    () => ({
      uProgress: { value: reduced ? 1 : 0 },
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uSize: { value: POINT_SIZE },
      uColor: { value: paper ?? new THREE.Vector3(1, 1, 1) },
      // Reduced motion never leaves the resolved state, so it starts there.
      uAlphaScatter: { value: reduced ? ALPHA_RESOLVED : ALPHA_SCATTER },
      uAlphaResolved: { value: ALPHA_RESOLVED },
      uDepthRange: { value: new THREE.Vector2(0, 1) },
    }),
    [paper, reduced],
  );

  /* --- Scroll. One scrubbed ScrollTrigger, killed on unmount. ------------- */

  useEffect(() => {
    if (reduced) return;
    const hero = document.querySelector(".hero");
    if (!hero) return;

    const tween = gsap.fromTo(
      progress.current,
      { value: 0 },
      {
        value: 1,
        ease: "none",
        scrollTrigger: {
          trigger: hero,
          start: "top top",
          // Not "bottom top". The canvas is inside the hero, so with that end
          // the cloud leaves the viewport at exactly the rate it resolves and
          // the lattice is never actually seen. Resolving over the first third
          // of the hero leaves roughly two thirds of the canvas on screen when
          // the lattice lands, which is the whole point of the effect.
          end: "35% top",
          scrub: 1,
        },
      },
    );

    return () => {
      tween.scrollTrigger?.kill();
      tween.kill();
    };
  }, [reduced]);

  /* --- Pointer. Read off the window: the canvas takes no pointer events. -- */

  useEffect(() => {
    if (reduced) return;
    const target = pointer.current;
    const onMove = (event: PointerEvent) => {
      target.x = (event.clientX / window.innerWidth) * 2 - 1;
      target.y = -((event.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [reduced]);

  /* --- Teardown. R3F does not own what it was handed. --------------------- */

  useEffect(() => {
    const disposable = geometry;
    return () => disposable.dispose();
  }, [geometry]);

  /* --- Frame ------------------------------------------------------------- */

  useFrame((state, delta) => {
    const material = materialRef.current;
    if (!material) return;

    const camera = state.camera as THREE.PerspectiveCamera;
    const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const aspect = state.size.width / state.size.height;

    const fitHeight = height / 2 / Math.tan(halfFov);
    const fitWidth = LATTICE_WIDTH / 2 / (Math.tan(halfFov) * aspect);
    // On a narrow viewport, fitting the full width would push the camera so far
    // back the points vanish, so the lattice is allowed to run off the sides.
    const distance = Math.min(Math.max(fitHeight, fitWidth), fitHeight * 1.5);

    camera.position.z = distance;
    material.uniforms.uPixelRatio.value = state.gl.getPixelRatio();
    material.uniforms.uDepthRange.value.set(distance - SCATTER.z / 2, distance + SCATTER.z / 2);

    if (reduced) {
      camera.lookAt(0, 0, 0);
      return;
    }

    elapsed.current += delta;
    material.uniforms.uProgress.value = progress.current.value;
    material.uniforms.uTime.value = elapsed.current;

    camera.position.x = THREE.MathUtils.damp(
      camera.position.x,
      pointer.current.x * DRIFT,
      DRIFT_DAMPING,
      delta,
    );
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      pointer.current.y * DRIFT,
      DRIFT_DAMPING,
      delta,
    );
    camera.lookAt(0, 0, 0);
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
