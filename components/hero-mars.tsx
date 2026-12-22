"use client";

/**
 * Mars, behind the dust in the hero.
 *
 * The surface comes from Ridgeline's landing globe, repainted in this site's
 * own ink, amber and paper. It is a separate object drawn before the point
 * field, so the field itself knows nothing about it. It fades out before the
 * camera sets off for About.
 */

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { journey } from "@/components/camera-rig";
import { heroDistance } from "@/components/point-field";
import bakeFragment from "@/shaders/mars-bake.frag.glsl";
import bakeVertex from "@/shaders/mars-bake.vert.glsl";
import marsFragment from "@/shaders/hero-mars.frag.glsl";
import marsVertex from "@/shaders/hero-mars.vert.glsl";

// behind the whole scatter box, so no dust can end up inside it
const MARS_Z = -6;
// radians a second, one turn in about two and a half minutes
const TURN = 0.042;
const FIRST_FACE = 2.1;
const TILT = 0.3;
// how far the glow goes past the surface, in radii
const REACH = 1.14;
// share of the camera's departure it takes to disappear
const GONE_BY = 0.4;
// how much of the page's own scroll it follows. keeps the lit side off the
// index text as that text moves up.
const RISE = 0.7;
const ARRIVE_SECONDS = 1.6;
const SUN = new THREE.Vector3(-0.72, 0.56, 0.34).normalize();

// centre as a share of the frame, radius as a share of its height and width
const LANDSCAPE = { x: 0.83, y: 0.5, tall: 0.4, wide: 0.29 };
const PORTRAIT = { x: 0.84, y: 0.4, tall: 0.24, wide: 0.46 };

function tokenColour(name: string): THREE.Vector3 {
  const styles = getComputedStyle(document.documentElement);
  const hex = styles.getPropertyValue(name).trim().slice(1);
  const packed = parseInt(hex, 16);
  return new THREE.Vector3(
    (packed >> 16) & 255,
    (packed >> 8) & 255,
    packed & 255,
  ).divideScalar(255);
}

function drawSurface(gl: THREE.WebGLRenderer, width: number) {
  const target = new THREE.WebGLRenderTarget(width, width / 2, {
    depthBuffer: false,
    wrapS: THREE.RepeatWrapping,
  });
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: bakeVertex,
      fragmentShader: bakeFragment,
    }),
  );
  sheet.frustumCulled = false;

  const previous = gl.getRenderTarget();
  gl.setRenderTarget(target);
  gl.render(sheet, new THREE.Camera());
  gl.setRenderTarget(previous);

  sheet.geometry.dispose();
  sheet.material.dispose();
  return target;
}

export default function HeroMars({
  columns,
  rows,
  compact,
  reduced,
}: {
  columns: number;
  rows: number;
  compact: boolean;
  reduced: boolean;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.ShaderMaterial>(null);
  const surface = useRef<THREE.WebGLRenderTarget | null>(null);
  const arrived = useRef(0);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);

  const uniforms = useMemo(
    () => ({
      uSurface: { value: null as THREE.Texture | null },
      uInk: { value: tokenColour("--ink") },
      uAccent: { value: tokenColour("--accent") },
      uPaper: { value: tokenColour("--paper") },
      uSun: { value: SUN },
      uSpin: { value: FIRST_FACE },
      uTilt: { value: TILT },
      uFade: { value: 0 },
      uPixel: { value: 0.004 },
      uReach: { value: REACH },
    }),
    [],
  );

  useEffect(() => {
    const drawn = drawSurface(gl, compact ? 1024 : 2048);
    surface.current = drawn;
    // reduced motion only draws when asked
    invalidate();
    return () => {
      surface.current = null;
      drawn.dispose();
    };
  }, [gl, compact, invalidate]);

  useFrame((state, delta) => {
    const body = mesh.current;
    const paint = material.current;
    if (!body || !paint) return;

    const leaving = THREE.MathUtils.smoothstep(journey.delaminate, 0, GONE_BY);
    body.visible = surface.current !== null && leaving < 1;
    if (!body.visible || !surface.current) return;

    if (reduced) {
      arrived.current = 1;
    } else {
      const step = Math.min(delta, 0.1);
      arrived.current = Math.min(1, arrived.current + step / ARRIVE_SECONDS);
      paint.uniforms.uSpin.value += step * TURN;
    }

    // sized from where the hero camera rests, so flying in still makes it grow
    const { width, height } = state.size;
    const fov = (state.camera as THREE.PerspectiveCamera).fov;
    const rest = heroDistance(columns, rows, width / height, fov);
    const frameH =
      2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2) * (rest - MARS_Z);
    const perPixel = frameH / height;
    const spot = width > height ? LANDSCAPE : PORTRAIT;
    const radius = Math.min(height * spot.tall, width * spot.wide);

    // the hero resolves over its first 35 percent, then departs
    const scrolled = journey.resolve * 0.35 + journey.delaminate * 0.65;
    const lift = reduced ? 0 : scrolled * RISE;

    body.position.set(
      (spot.x - 0.5) * width * perPixel,
      (0.5 - spot.y + lift) * height * perPixel,
      MARS_Z,
    );
    body.scale.setScalar(2 * radius * REACH * perPixel);

    paint.uniforms.uSurface.value = surface.current.texture;
    paint.uniforms.uPixel.value = 1.5 / (radius * state.gl.getPixelRatio());
    paint.uniforms.uFade.value = arrived.current * (1 - leaving);
  });

  return (
    <mesh ref={mesh} visible={false} renderOrder={-1} raycast={() => null}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial
        ref={material}
        vertexShader={marsVertex}
        fragmentShader={marsFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
}
