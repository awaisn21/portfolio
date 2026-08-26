"use client";

/**
 * Station 3. Four textured planes in a coverflow ring, as real meshes.
 *
 * The maths is the reference implementation's, driving mesh transforms instead
 * of CSS: one fractional index is the whole state, every offset folds to the
 * shorter way round the ring so there are no cloned meshes, and the settle is
 * an exponential ease rather than a spring.
 *
 * Input does not happen here. The canvas takes no pointer events, so the drag,
 * the arrow keys and the scroll all arrive from `components/work.tsx` through
 * `ringStore`. This file only reads the index and moves the meshes.
 */

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { journey, WORK_STATION_Z } from "@/components/camera-rig";
import { PROJECTS, planeSrc } from "@/components/work-list";

/* -------------------------------------------------------------------------- */
/* The ring                                                                   */
/* -------------------------------------------------------------------------- */

/** 3:2, in world units. */
export const PLANE_W = 6.4;
export const PLANE_H = 4.27;

/** How far apart consecutive cards sit before the fold pulls them back. */
const PITCH = PLANE_W * 1.05;

/**
 * How much of the frame's width the centred plane takes.
 *
 * The distance that produces it depends on the aspect ratio, so it is computed
 * per frame rather than fixed: at 1440x900 it lands around 10 units, and on a
 * 768 wide frame a fixed 10 would put the centre plane wider than the viewport
 * with both neighbours off screen, which is not a coverflow.
 */
const PLANE_SHARE_OF_WIDTH = 0.5;
const RING_DISTANCE_MIN = 9;
const RING_DISTANCE_MAX = 24;

/** A sensible starting z, replaced on the first frame. */
export const RING_Z = WORK_STATION_Z - 10;
export const RING_Y = 0.85;

/** Where the ring hangs, for a given frame shape. */
function ringDistance(aspect: number, fov: number): number {
  const halfFov = THREE.MathUtils.degToRad(fov) / 2;
  const wanted = PLANE_W / PLANE_SHARE_OF_WIDTH;
  const distance = wanted / (2 * Math.tan(halfFov) * aspect);
  return THREE.MathUtils.clamp(distance, RING_DISTANCE_MIN, RING_DISTANCE_MAX);
}

const COUNT = PROJECTS.length;

/** The exponential settle. Not a spring. Slow enough to ease in, not snap. */
const SETTLE = 0.11;

/**
 * The ring's index, shared between the canvas and the DOM.
 *
 * `work.tsx` needs to re-render when the centred card changes, so this is a
 * real subscribable store; the fractional position is not, because it changes
 * every frame and has no business causing a render.
 */
function createRingStore() {
  let target = 0;
  let position = 0;
  let centred = 0;
  const listeners = new Set<() => void>();

  const announce = () => {
    const next = ((Math.round(position) % COUNT) + COUNT) % COUNT;
    if (next === centred) return;
    centred = next;
    for (const listener of listeners) listener();
  };

  return {
    /** Ease `position` toward `target`. Called once a frame by the ring. */
    advance() {
      position += (target - position) * SETTLE;
      if (Math.abs(target - position) < 0.0005) position = target;
      announce();
      return position;
    },
    /** During a drag the index follows the pointer with no easing. */
    dragTo(value: number) {
      position = value;
      target = value;
      announce();
    },
    /** Snap to a whole card. */
    settleOn(index: number) {
      target = Math.round(index);
    },
    step(delta: number) {
      target = Math.round(target) + delta;
    },
    /** Centre a specific project, taking the shorter way round. */
    centre(index: number) {
      const current = ((Math.round(target) % COUNT) + COUNT) % COUNT;
      let step = index - current;
      if (step > COUNT / 2) step -= COUNT;
      if (step < -COUNT / 2) step += COUNT;
      target = Math.round(target) + step;
    },
    get position() {
      return position;
    },
    get target() {
      return target;
    },
    getCentred: () => centred,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const ringStore = createRingStore();

/** The shorter way round: an offset of 3 on a four card ring is really -1. */
function fold(offset: number): number {
  let folded = offset;
  while (folded > COUNT / 2) folded -= COUNT;
  while (folded < -COUNT / 2) folded += COUNT;
  return folded;
}

/** Where a card sits, given the fractional index. The reference maths. */
export function placeCard(index: number, position: number) {
  const offset = fold(index - position);
  const distance = Math.abs(offset);
  const ramp = Math.pow(distance, 0.56);
  const tilt = Math.min(44 * ramp, 82) * Math.sign(offset);
  return {
    offset,
    distance,
    x: offset * PITCH,
    z: -0.6 * PLANE_W * ramp,
    tiltRadians: THREE.MathUtils.degToRad(tilt),
    opacity: Math.max(0, 1 - 0.1 * distance),
  };
}

/* -------------------------------------------------------------------------- */
/* Textures                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The plates, loaded once and never colour corrected.
 *
 * `SRGBColorSpace` on the texture with three's sRGB output is a round trip, so
 * the pixels that reach the screen are the pixels in the file. `toneMapped` is
 * off on the material for the same reason. Nothing here tints, filters or
 * corrects: the files are already monochrome and already on the ink-paper
 * line.
 *
 * They live outside React because they are static and shared, and because the
 * React Compiler rules rightly refuse to let an effect mutate something a hook
 * returned.
 */
const plateCache: THREE.Texture[] = [];

function loadPlates(): THREE.Texture[] {
  if (plateCache.length === 0) {
    const loader = new THREE.TextureLoader();
    for (const project of PROJECTS) {
      const texture = loader.load(planeSrc(project.slug));
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.generateMipmaps = true;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      plateCache.push(texture);
    }
  }
  return plateCache;
}

function sharpenPlates(maxAnisotropy: number) {
  for (const texture of plateCache) {
    texture.anisotropy = maxAnisotropy;
    texture.needsUpdate = true;
  }
}

function disposePlates() {
  for (const texture of plateCache) texture.dispose();
  plateCache.length = 0;
}

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

/** Reused per frame so projecting the ring's footprint allocates nothing. */
const CORNER = new THREE.Vector3();
const CORNERS: readonly [number, number][] = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
  [0.5, 0.5],
];

export default function WorkRing({ reduced }: { reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  /** The last footprint written to the DOM, so it is written only on change. */
  const footprint = useRef("");
  const maxAnisotropy = useThree((state) =>
    state.gl.capabilities.getMaxAnisotropy(),
  );
  const canvas = useThree((state) => state.gl.domElement);
  const plates = loadPlates();

  useEffect(() => {
    sharpenPlates(maxAnisotropy);
    journey.ringHalf.set(PLANE_W / 2, PLANE_H / 2);
    return disposePlates;
  }, [maxAnisotropy]);

  useFrame((state) => {
    // Under reduced motion the ring never turns: the DOM list is the section.
    const position = reduced ? 0 : ringStore.advance();
    // The ring only exists where it is the subject. Without this the planes are
    // still in the scene 44 units behind the hero, painting faint rectangles
    // over the point field from the very first screen.
    const presence = journey.gather;
    const present = presence > 0.01;

    const camera = state.camera as THREE.PerspectiveCamera;
    const ringZ =
      WORK_STATION_Z -
      ringDistance(state.size.width / state.size.height, camera.fov);
    if (group.current) group.current.position.z = ringZ;

    for (let index = 0; index < COUNT; index += 1) {
      const mesh = meshes.current[index];
      if (!mesh) continue;
      const card = placeCard(index, position);

      mesh.position.set(card.x, 0, card.z);
      mesh.rotation.y = card.tiltRadians;
      mesh.visible = present && card.opacity > 0.001;
      // Nearest to centre paints last, so the centre card is always in front.
      mesh.renderOrder = Math.round((COUNT - card.distance) * 10);

      const material = mesh.material as THREE.MeshBasicMaterial;
      material.opacity = card.opacity * presence;

      if (card.distance < 0.5) {
        // The focus racks onto whatever is centred, so its neighbours defocus
        // through the same circle of confusion the point field already uses.
        journey.ringCentre.set(card.x, RING_Y, ringZ + card.z);
      }
    }

    // Publish where the planes land on screen, in CSS pixels.
    //
    // The plates are the one place on this site that carries colour, so the
    // palette test has to know exactly which pixels are allowed to leave the
    // ink-paper line. Projecting the corners here is the only place that
    // knows; the alternative is a test that guesses at the geometry.
    // `closest`, not `parentElement`: R3F wraps the canvas in its own divs, so
    // the stage is not necessarily the immediate parent.
    const stage = canvas.closest(".scene-canvas");
    if (!stage) return;

    if (!present) {
      if (footprint.current !== "") {
        footprint.current = "";
        stage.removeAttribute("data-ring");
      }
      return;
    }

    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const mesh of meshes.current) {
      if (!mesh?.visible) continue;
      for (const [u, v] of CORNERS) {
        CORNER.set(u * PLANE_W, v * PLANE_H, 0)
          .applyMatrix4(mesh.matrixWorld)
          .project(state.camera);
        const x = ((CORNER.x + 1) / 2) * state.size.width;
        const y = ((1 - CORNER.y) / 2) * state.size.height;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    }
    if (!Number.isFinite(left)) return;

    const next = [
      Math.floor(left),
      Math.floor(top),
      Math.ceil(right - left),
      Math.ceil(bottom - top),
    ].join(",");
    if (next !== footprint.current) {
      footprint.current = next;
      stage.setAttribute("data-ring", next);
    }
  });

  return (
    <group ref={group} position={[0, RING_Y, RING_Z]}>
      {PROJECTS.map((project, index) => (
        <mesh
          key={project.slug}
          ref={(node) => {
            meshes.current[index] = node;
          }}
          raycast={() => null}
        >
          <planeGeometry args={[PLANE_W, PLANE_H]} />
          <meshBasicMaterial
            map={plates[index]}
            transparent
            opacity={1}
            toneMapped={false}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}
