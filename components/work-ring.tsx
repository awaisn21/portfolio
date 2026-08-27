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

/**
 * 3:2, in world units.
 *
 * Smaller than it was. The on-screen size is set by the viewing distance
 * below, not by this, so shrinking the plane does not shrink the card: it
 * keeps the whole bank inside the point shell at narrow aspect ratios, where
 * the distance needed to fit the neighbours is more than twice what it is at
 * 1440.
 */
export const PLANE_W = 4.8;
export const PLANE_H = 3.2;

/** How far apart consecutive cards sit before the fold pulls them back. */
const PITCH = PLANE_W * 1.05;

/* -------------------------------------------------------------------------- */
/* The band                                                                   */
/*                                                                            */
/* The ring lives in the top 58% of the viewport and nothing else. The bottom  */
/* 42% is reserved for the card copy, which is real space rather than an       */
/* overlay, so the two can never sit on top of each other.                     */
/* -------------------------------------------------------------------------- */

/** The ring's share of the viewport height. */
const BAND = 0.58;

/** Where the ring's projected centre sits, as a fraction of viewport height. */
const BAND_CENTRE = 0.3;

/** Clearance from the band's bottom edge. */
const BAND_MARGIN = 0.04;

/** Clearance at the top: the letterbox closes to 6vh, and then some. */
const LETTERBOX_CLEARANCE = 0.08;

/**
 * The tallest the centre plane may be projected, as a fraction of viewport
 * height. Whichever side of the centre runs out of room first decides it.
 */
const BAND_HEIGHT =
  2 * Math.min(BAND - BAND_MARGIN - BAND_CENTRE, BAND_CENTRE - LETTERBOX_CLEARANCE);

/** How close a neighbour's outer corner may come to the frame edge, in NDC. */
const EDGE_SAFE = 0.94;

/**
 * The outermost corner of a distance-1 neighbour, in the ring's own space.
 *
 * This is the ring maths read back, not a new rule: `x = offset * pitch`,
 * `z = -0.6 * planeWidth * ramp` and `tilt = 44 degrees` at distance 1, with
 * the plane's own half width swung round by that tilt. A tilted neighbour
 * reaches further than the centre plane does, so it, not the centre plane, is
 * what decides whether the bank fits across the frame.
 */
const NEIGHBOUR_TILT = THREE.MathUtils.degToRad(44);
const NEIGHBOUR_X = PLANE_W * 1.05 + (PLANE_W / 2) * Math.cos(NEIGHBOUR_TILT);
const NEIGHBOUR_Z =
  -0.6 * PLANE_W - (PLANE_W / 2) * Math.sin(NEIGHBOUR_TILT);

/**
 * When the planes go, as fractions of the distance the camera holds them at.
 *
 * Full presence while it is holding, then out over the first stretch of the
 * approach, so they are gone well before the camera is close enough for them
 * to fill the frame. Fractions rather than world units because the holding
 * distance is itself computed from the frame's shape.
 */
const RING_FADE_FROM = 0.9;
const RING_FADE_TO = 0.55;

/** Kept inside the point shell, which spans 3 to 23 units in front of the station. */
const RING_DISTANCE_MIN = 6;
const RING_DISTANCE_MAX = 21;

/** A sensible starting placement, replaced on the first frame. */
export const RING_Z = WORK_STATION_Z - 9;
export const RING_Y = 1.4;

/**
 * How far back the ring hangs, for a given frame shape.
 *
 * Two constraints, and the further of the two wins: the centre plane's
 * projected height has to fit the band, and both neighbours have to be inside
 * the frame with their tilt applied. On a portrait frame the second is much
 * the harder one.
 */
function ringDistance(aspect: number, fov: number): number {
  const half = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  const forHeight = PLANE_H / (2 * half * BAND_HEIGHT);
  const forNeighbours = NEIGHBOUR_X / (EDGE_SAFE * half * aspect) + NEIGHBOUR_Z;
  return THREE.MathUtils.clamp(
    Math.max(forHeight, forNeighbours),
    RING_DISTANCE_MIN,
    RING_DISTANCE_MAX,
  );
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

/** Reused per frame so projecting the ring allocates nothing. */
const CORNER = new THREE.Vector3();
const UP = new THREE.Vector3();
const FORWARD = new THREE.Vector3();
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
    //
    // It also goes as the section releases: the camera's path from station 3
    // to station 4 runs through where the planes hang, so without this it
    // flies through them and they fill the frame on the way out, over the copy
    // that is still in the band.
    const camera = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / state.size.height;
    const ringZ = WORK_STATION_Z - ringDistance(aspect, camera.fov);

    // Gone before the camera can reach it. The path from station 3 to station 4
    // runs through where the planes hang, so without this the camera flies
    // through them on the way out and they fill the frame over the copy that
    // is still in the band. Keyed to the camera's own distance rather than to
    // a scroll fraction, because the camera is damped and a fraction is a
    // frame or two out of phase with where it actually is.
    const holdAt = WORK_STATION_Z - ringZ;
    const approach = THREE.MathUtils.clamp(
      ((camera.position.z - ringZ) / holdAt - RING_FADE_TO) /
        (RING_FADE_FROM - RING_FADE_TO),
      0,
      1,
    );
    const presence = journey.gather * approach;
    const present = presence > 0.01;

    /*
     * Put the ring's projected centre where the band wants it, rather than
     * placing it in world space and hoping.
     *
     * The camera drifts toward the pointer, which at this distance is worth
     * several percent of the viewport: enough to walk the plane bank down into
     * the reserved text band, or a neighbour off the frame edge. So the ring
     * is placed along the camera's own axes instead of in absolute world
     * space, which lands its centre on the band exactly whatever the camera is
     * doing. Solved rather than corrected: a feedback step would chase the
     * drift, and chasing oscillates.
     */
    const dist = Math.max(1, camera.position.z - ringZ);
    const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    if (group.current) {
      camera.updateMatrixWorld();
      const basis = camera.matrixWorld.elements;
      UP.set(basis[4], basis[5], basis[6]);
      FORWARD.set(-basis[8], -basis[9], -basis[10]);
      group.current.position
        .copy(camera.position)
        .addScaledVector(FORWARD, dist)
        .addScaledVector(UP, (1 - 2 * BAND_CENTRE) * halfFov * dist);
    }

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
        const origin = group.current?.position;
        if (origin) {
          journey.ringCentre.set(
            origin.x + card.x,
            origin.y,
            origin.z + card.z,
          );
        }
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
    const frameW = state.size.width;
    const frameH = state.size.height;
    for (const mesh of meshes.current) {
      if (!mesh?.visible) continue;
      let l = Infinity;
      let t = Infinity;
      let r = -Infinity;
      let b = -Infinity;
      for (const [u, v] of CORNERS) {
        CORNER.set(u * PLANE_W, v * PLANE_H, 0)
          .applyMatrix4(mesh.matrixWorld)
          .project(state.camera);
        const x = ((CORNER.x + 1) / 2) * frameW;
        const y = ((1 - CORNER.y) / 2) * frameH;
        l = Math.min(l, x);
        t = Math.min(t, y);
        r = Math.max(r, x);
        b = Math.max(b, y);
      }
      // A four card ring always has a back card, and it is off screen at every
      // aspect. Folding it into the union would report a footprint that
      // reaches the frame edge without a single plane pixel being painted
      // there, which would hand the palette test an exemption it has not
      // earned.
      if (r <= 0 || l >= frameW || b <= 0 || t >= frameH) continue;
      left = Math.min(left, l);
      top = Math.min(top, t);
      right = Math.max(right, r);
      bottom = Math.max(bottom, b);
    }
    if (!Number.isFinite(left)) return;

    // Clamped to the frame: the back card of a four card ring sits off screen
    // at every aspect, and a footprint that ran past the edge would overstate
    // both the palette exemption and the overlap check.
    left = Math.max(0, Math.min(left, frameW));
    right = Math.max(0, Math.min(right, frameW));
    top = Math.max(0, Math.min(top, frameH));
    bottom = Math.max(0, Math.min(bottom, frameH));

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
