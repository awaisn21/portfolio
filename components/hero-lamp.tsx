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

/** Where the slit stands across the frame. */
const SLIT_AT = 0.78;

/** How far the measured curve reaches, as fractions of the frame's width. */
const REACH_LEFT = 0.34;
const REACH_RIGHT = 0.06;
const SPAN = REACH_LEFT + REACH_RIGHT;

/** Where the slit sits inside that span, in the quad's own uv. */
const SLIT_U = REACH_LEFT / SPAN;

/** How much the wash weakens by the bottom of the wall. */
const TAPER = 0.88;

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
      uTaper: { value: TAPER },
      uSlitU: { value: SLIT_U },
      uSpan: { value: SPAN },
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

    const slitX = (SLIT_AT * 2 - 1) * (visibleW / 2);
    const quadW = SPAN * visibleW;
    const quadH = visibleH * 1.04;
    // The slit sits SLIT_U across the quad, so the quad's centre is offset.
    const centreX = slitX - (SLIT_U - 0.5) * quadW;

    wallNode.position.set(centreX, 0, LAMP_Z);
    wallNode.scale.set(quadW, quadH, 1);

    // The floor: the same curve read across a surface lying under the beam.
    const floorDepth = visibleH * 0.9;
    floorNode.position.set(centreX, -visibleH / 2, LAMP_Z + floorDepth * 0.15);
    floorNode.scale.set(quadW, floorDepth, 1);

    // The field reads the same source, so one lamp lights one room.
    const falloff = POINT_FALLOFF_K / (visibleW * visibleW);
    LAMP_POSITION.set(slitX, visibleH * 0.12, LAMP_Z);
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
      CORNER.set(
        centreX + u * (quadW + reach),
        v * (quadH + reach),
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
