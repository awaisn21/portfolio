"use client";

/**
 * The practical light in the hero.
 *
 * Real geometry in the scene rather than a CSS gradient over it, so the camera
 * drift moves it the way it moves everything else, and so the point field can
 * be lit by the same position.
 *
 * It belongs to the hero and only the hero: `journey.lamp` takes it to zero as
 * the camera leaves station 1, which is what keeps colour out of the About
 * strata, the work ring's shell, and everything below.
 */

import { useCallback, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { journey } from "@/components/camera-rig";
import fragmentShader from "@/shaders/hero-lamp.frag.glsl";
import vertexShader from "@/shaders/hero-lamp.vert.glsl";

/* -------------------------------------------------------------------------- */
/* Placement                                                                  */
/* -------------------------------------------------------------------------- */

/** Slightly in front of the lattice, so the room sits behind the field. */
const LAMP_Z = 0.8;

/** Where the crack stands across the frame. */
const CRACK_AT = 0.13;

/**
 * Where it starts and stops emitting, as shares of the frame's height.
 *
 * This is the whole of the fix. A light with ends falls off radially past
 * them, so the top and bottom of the frame go dark on their own and there is
 * no rectangle. There is no light at all above 15%.
 */
const SEGMENT_TOP = 0.15;
const SEGMENT_BOTTOM = 0.95;

/**
 * How much frame the geometry covers.
 *
 * Generously more than anything it lights, in every direction, so its own
 * boundary can never be seen. The falloff is computed from frame coordinates
 * rather than from the quad's own extent, so making it larger costs nothing
 * but fill.
 */
const QUAD_W = 2.4;
const QUAD_H = 2.6;

/** How far the field is lit. Scaled by the visible width, like the shaft. */
const POINT_FALLOFF_K = 548;

/** How much of the way to the lamp a fully lit point is tinted. */
const POINT_TINT = 0.85;

/** Where the light is this frame. Reused so the frame loop allocates nothing. */
export const LAMP_POSITION = new THREE.Vector3();

/** Reused per frame so publishing the lit region allocates nothing. */
const CORNER = new THREE.Vector3();
const CORNERS: readonly [number, number][] = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
  [0.5, 0.5],
];

function readColour(name: string): THREE.Vector3 | null {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(raw);
  if (!hex) return null;
  return new THREE.Vector3(
    parseInt(hex[1], 16) / 255,
    parseInt(hex[2], 16) / 255,
    parseInt(hex[3], 16) / 255,
  );
}

export default function HeroLamp() {
  const wall = useRef<THREE.Mesh>(null);
  const floor = useRef<THREE.Mesh>(null);
  const wallMaterial = useRef<THREE.ShaderMaterial>(null);
  const floorMaterial = useRef<THREE.ShaderMaterial>(null);
  const footprint = useRef("");
  const canvas = useThree((state) => state.gl.domElement);

  // Measured values, read from the stylesheet rather than written here.
  const palette = useMemo(
    () => ({
      ambient: readColour("--lamp-ambient"),
      pool: readColour("--lamp-pool"),
      mid: readColour("--lamp-mid"),
      wall: readColour("--lamp-wall"),
      wash: readColour("--lamp-wash"),
      core: readColour("--lamp"),
    }),
    [],
  );

  const build = useCallback(
    (isFloor: number) => ({
      uStrength: { value: 0 },
      uAmbient: { value: palette.ambient ?? new THREE.Vector3() },
      uPool: { value: palette.pool ?? new THREE.Vector3() },
      uMid: { value: palette.mid ?? new THREE.Vector3() },
      uWall: { value: palette.wall ?? new THREE.Vector3() },
      uWash: { value: palette.wash ?? new THREE.Vector3() },
      uCore: { value: palette.core ?? new THREE.Vector3() },
      uAspect: { value: 1.6 },
      uQuadW: { value: QUAD_W },
      uQuadH: { value: isFloor ? 1 : QUAD_H },
      uCrackX: { value: CRACK_AT },
      uSegTop: { value: SEGMENT_TOP },
      uSegBottom: { value: SEGMENT_BOTTOM },
      uFloor: { value: isFloor },
    }),
    [palette],
  );

  const wallUniforms = useMemo(() => build(0), [build]);
  const floorUniforms = useMemo(() => build(1), [build]);

  useFrame((state) => {
    const wallNode = wall.current;
    const floorNode = floor.current;
    if (!wallNode || !floorNode) return;
    if (!wallMaterial.current || !floorMaterial.current) return;

    const strength = journey.lamp;
    wallMaterial.current.uniforms.uStrength.value = strength;
    floorMaterial.current.uniforms.uStrength.value = strength;
    wallNode.visible = strength > 0.002;
    floorNode.visible = strength > 0.002;

    // Sized from the frame, placed in world space. The camera's own drift then
    // moves it the way it moves everything else, which is the point of it
    // being geometry rather than an overlay.
    const camera = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / state.size.height;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const depth = Math.max(1, camera.position.z - LAMP_Z);
    const visibleW = 2 * half * aspect * depth;
    const visibleH = 2 * half * depth;

    const crackX = (CRACK_AT * 2 - 1) * (visibleW / 2);
    // The hot core, in world space: 63% down the frame from the top.
    const coreY = (0.5 - 0.63) * visibleH;

    // Centred on the frame, and much larger than it, so no edge can show.
    wallNode.position.set(0, 0, LAMP_Z);
    wallNode.scale.set(visibleW * QUAD_W, visibleH * QUAD_H, 1);
    wallMaterial.current.uniforms.uAspect.value = aspect;

    // The floor lies under the beam. Its own band fades well inside its edges.
    const floorDepth = visibleH * 1.6;
    floorNode.position.set(0, -visibleH / 2, LAMP_Z + floorDepth * 0.1);
    floorNode.scale.set(visibleW * QUAD_W, floorDepth, 1);
    floorMaterial.current.uniforms.uAspect.value = aspect;

    // The field reads the same source, so one lamp lights one room.
    const falloff = POINT_FALLOFF_K / (visibleW * visibleW);
    LAMP_POSITION.set(crackX, coreY, LAMP_Z);
    journey.lampPosition.copy(LAMP_POSITION);
    journey.lampFalloff = falloff;
    journey.lampTint = POINT_TINT;

    const stage = canvas.closest(".scene-canvas");
    if (!stage) return;

    if (!wallNode.visible) {
      if (footprint.current !== "") {
        footprint.current = "";
        stage.removeAttribute("data-lamp");
      }
      return;
    }

    /*
     * Publish where the light actually lands on screen.
     *
     * The lamp is the one place colour exists outside the project planes, so
     * the palette test has to know exactly which pixels are allowed to leave
     * the ink-paper line. The box is the wall's own quad widened by the radius
     * at which the field's tint drops below a percent, because the lit points
     * reach a little further than the wall does.
     */
    // Where the field's tint stops being detectable at all. The wall carries
    // the colour; a lit point only leaves the ink-paper line by a couple of
    // units at this tint, so widening the exemption by the point field's full
    // two percent radius was claiming a third of the frame the wall never
    // touches.
    const faintest = 0.15 / POINT_TINT;
    const reach = Math.sqrt(
      Math.max(0, (strength / faintest - 1) / falloff),
    );
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const [u, v] of CORNERS) {
      // The lit region, not the geometry: the quad reaches far past anything
      // it lights, and the palette exemption may only cover what is actually
      // warm. Left of the crack the wash reaches a third of the width; right
      // of it, almost nothing; and the segment's own ends bound it vertically.
      CORNER.set(
        crackX + (u > 0 ? (0.34 * visibleW + reach) : -(0.07 * visibleW + reach)),
        coreY + v * (visibleH * (SEGMENT_BOTTOM - SEGMENT_TOP) + 2 * reach),
        LAMP_Z,
      ).project(state.camera);
      const x = ((CORNER.x + 1) / 2) * state.size.width;
      const y = ((1 - CORNER.y) / 2) * state.size.height;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    left = Math.max(0, Math.min(left, state.size.width));
    right = Math.max(0, Math.min(right, state.size.width));
    top = Math.max(0, Math.min(top, state.size.height));
    bottom = Math.max(0, Math.min(bottom, state.size.height));

    const next = [
      Math.floor(left),
      Math.floor(top),
      Math.ceil(right - left),
      Math.ceil(bottom - top),
    ].join(",");
    if (next !== footprint.current) {
      footprint.current = next;
      stage.setAttribute("data-lamp", next);
    }
  });

  if (!palette.core || !palette.wall || !palette.ambient) return null;

  return (
    <group renderOrder={-1}>
      {/* The back wall, catching the wash. The plateau in the curve is this
          surface, not a smoothing of the gradient. */}
      <mesh ref={wall} raycast={() => null} renderOrder={-2}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          ref={wallMaterial}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          uniforms={wallUniforms}
          transparent
          depthWrite={false}
          depthTest={false}
          blending={THREE.NormalBlending}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* The floor, with the pool where the beam lands. */}
      <mesh ref={floor} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} renderOrder={-1}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          ref={floorMaterial}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          uniforms={floorUniforms}
          transparent
          depthWrite={false}
          depthTest={false}
          blending={THREE.NormalBlending}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}
