"use client";

/**
 * The camera's journey down the page.
 *
 * One scrubbed ScrollTrigger over the whole document writes a single
 * normalised `progress` (0..1). Everything else in the scene reads from the
 * `journey` object below rather than owning its own scroll binding, so there
 * is exactly one place the scroll is measured.
 *
 * Lenis and GSAP stay the scroll authority: nothing here drives scroll, and
 * no content is moved into the canvas. The camera only reads.
 */

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { gsap } from "@/lib/gsap";
import { heroDistance } from "@/components/point-field";

/* -------------------------------------------------------------------------- */
/* Shared journey state                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Written here once a frame, read by `components/point-field.tsx`. A plain
 * object rather than context or props: there is one scene, one camera and one
 * journey, and a per-frame value has no business causing a React render.
 */
export const journey = {
  /** 0..1 across the whole document. */
  progress: 0,
  /** Station 1's own progress: 0 scattered, 1 resolved into the flat lattice. */
  resolve: 0,
  /** 0 at the flat lattice, 1 at the four strata. */
  delaminate: 0,
  /** Scroll speed, normalised and clamped to -1..1. */
  velocity: 0,
  /** 0 at the strata, 1 once the points have gathered into the ring's shell. */
  gather: 0,
  /** 0..1 across the work section, so the ring can advance on scroll alone. */
  work: 0,
  /** How strongly the hero's practical light is on. Zero once it is behind us. */
  lamp: 0,
  /** Where that light is, in world space. Written by components/hero-lamp.tsx. */
  lampPosition: new THREE.Vector3(),
  /** Its inverse square constant, so the field falls off with the shaft. */
  lampFalloff: 0.055,
  /** How much of the way to the lamp a fully lit point is tinted. */
  lampTint: 0.85,
  /** Where the pointer lands on the focal plane, in world space. */
  pointer: new THREE.Vector3(0, 0, -1000),
  /** The centred plane of the work ring, in world space. */
  ringCentre: new THREE.Vector3(0, 0, -33),
  /** Half the width and height of a plane, so the field can keep off its face. */
  ringHalf: new THREE.Vector2(3.2, 2.135),
  /** Distance in front of the camera that is sharp. */
  focusDistance: 12,
};

/* -------------------------------------------------------------------------- */
/* The stations                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Where the camera sits at each station, in world z.
 *
 * Station 1 is the hero's own fit distance, per viewport, so the hero frames
 * exactly as it did before the camera could move.
 *
 * Stations 2 and 3 are absolute world positions rather than offsets, and they
 * are the values that put a stratum exactly on the focal plane at each About
 * beat: the strata sit at z -14 to -26, the focal plane is FOCUS_AHEAD in
 * front of the camera, and the four beats are evenly spaced down the section.
 * An offset from a distance that changes with aspect ratio cannot hold that
 * on every viewport. See docs/decisions.md.
 */
const STATION_Z = [Number.NaN, -7, -23, -59];

/** Station 3, where the work ring hangs. Read by `components/work-ring.tsx`. */
export const WORK_STATION_Z = STATION_Z[2];

/**
 * How much of each segment the camera spends still, at the station it just
 * arrived at, before leaving for the next one.
 *
 * The hero holds while the field resolves. About does not hold: the camera is
 * flying down through the strata for the whole section. Work holds almost all
 * of it, because the ring is the thing being read and a camera moving past it
 * would take it away.
 */
/**
 * Work holds for five of its six steps: four cards and then a hold on the
 * last one. Only the sixth releases the camera, so the ring's last rotation
 * and the section's exit are sequential rather than simultaneous.
 */
const HOLD = [0.35, 0, 5 / 6];

/** The window in which the points gather into the ring's shell. */
const GATHER_FROM = 0.82;

/**
 * Where the hero's practical light starts to go, and where it is gone.
 *
 * It belongs to the first station. Carrying it any further would put a warm
 * cast on the About strata and the work ring's shell, and colour lives in the
 * hero and the project planes only.
 */
const LAMP_HOLD = 0.5;
const LAMP_OUT = 0.9;

/** The sections the stations belong to, in document order. */
const STATION_IDS = ["intro", "about", "work", "contact"];

/**
 * Where in the hero's own scroll the camera leaves station 1. It is the point
 * the point field finishes resolving, so the lattice is whole for a moment
 * before it starts to come apart.
 */
const DEPART = 0.35;

/** How hard the camera chases the target. Lower trails more. */
const DOLLY_DAMPING = 3.2;

/** How far the camera leans toward the pointer. A few degrees at this depth. */
const DRIFT = 0.55;
const DRIFT_DAMPING = 1.8;

/** What the focal plane locks onto once the strata exist. */
const FOCUS_AHEAD = 5;

/** Scroll speed, in px/s, that saturates the smear. */
const VELOCITY_FULL = 3000;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export default function CameraRig({
  columns,
  rows,
  reduced,
  drift,
}: {
  columns: number;
  rows: number;
  reduced: boolean;
  drift: boolean;
}) {
  /** Written by the scrubbed ScrollTrigger, read on the next frame. */
  const scrolled = useRef({ value: 0 });
  const pointer = useRef({ x: 0, y: 0 });
  /** Each station's position on the 0..1 journey, measured from the document. */
  const anchors = useRef([0, 0.25, 0.6, 1]);
  const velocityOf = useRef<() => number>(() => 0);

  /* --- The one scroll binding ------------------------------------------- */

  useEffect(() => {
    const measure = () => {
      const max =
        document.documentElement.scrollHeight - window.innerHeight;
      if (max <= 0) return;
      anchors.current = STATION_IDS.map((id) => {
        const element = document.getElementById(id);
        if (!element) return 0;
        const top = element.getBoundingClientRect().top + window.scrollY;
        return clamp01(top / max);
      });
    };

    measure();

    if (reduced) {
      // No camera travel under reduced motion, so no scroll binding either.
      // The station is picked from the scroll position in the frame loop.
      return;
    }

    const tween = gsap.fromTo(
      scrolled.current,
      { value: 0 },
      {
        value: 1,
        ease: "none",
        scrollTrigger: {
          start: 0,
          end: "max",
          scrub: 1,
          onRefresh: measure,
        },
      },
    );

    const trigger = tween.scrollTrigger;
    velocityOf.current = () => trigger?.getVelocity() ?? 0;

    return () => {
      velocityOf.current = () => 0;
      trigger?.kill();
      tween.kill();
    };
  }, [reduced]);

  /* --- Pointer ----------------------------------------------------------- */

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

  /* --- Frame ------------------------------------------------------------- */

  useFrame((state, delta) => {
    const camera = state.camera as THREE.PerspectiveCamera;
    const base = heroDistance(
      columns,
      rows,
      state.size.width / state.size.height,
      camera.fov,
    );
    const stations = [base, ...STATION_Z.slice(1)];
    const marks = anchors.current;

    if (reduced) {
      // Each station renders its resolved state when scrolled to: the camera
      // steps between fixed positions rather than travelling between them.
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const here = max > 0 ? clamp01(window.scrollY / max) : 0;
      let station = 0;
      for (let i = 1; i < marks.length; i += 1) {
        if (here >= marks[i] - 1e-4) station = i;
      }
      journey.progress = here;
      journey.resolve = 1;
      journey.delaminate = station === 0 ? 0 : 1;
      journey.gather = station >= 2 ? 1 : 0;
      // Reduced motion: full strength at the hero, off everywhere else. No
      // flicker, no drift, no animation of any kind.
      journey.lamp = station === 0 ? 1 : 0;
      journey.work = station >= 2 ? 0.5 : 0;
      journey.velocity = 0;
      journey.pointer.set(0, 0, -1000);
      camera.position.set(0, 0, stations[station]);
      journey.focusDistance =
        station === 2
          ? Math.max(1, stations[2] - journey.ringCentre.z)
          : station === 0
            ? stations[0]
            : FOCUS_AHEAD + 4;
      camera.lookAt(0, 0, camera.position.z - base);
      return;
    }

    const progress = scrolled.current.value;
    journey.progress = progress;

    // The hero holds station 1 until the field has resolved, then leaves for
    // station 2 while the lattice comes apart. One ramp drives both.
    const heroSpan = Math.max(1e-6, marks[1] - marks[0]);
    const heroFraction = clamp01((progress - marks[0]) / heroSpan);
    const depart = clamp01((heroFraction - DEPART) / (1 - DEPART));
    journey.resolve = clamp01(heroFraction / DEPART);
    journey.delaminate = depart;
    journey.lamp =
      progress > marks[1]
        ? 0
        : 1 - clamp01((heroFraction - LAMP_HOLD) / (LAMP_OUT - LAMP_HOLD));

    // Where the camera wants to be: piecewise between the four stations, each
    // segment holding at its station before departing for the next.
    let target = stations[stations.length - 1];
    // 0, not 1: before About there is nothing to gather toward, and seeding
    // this at 1 put the shell and the whole work ring behind the hero.
    let aboutFraction = 0;
    for (let i = 0; i < stations.length - 1; i += 1) {
      if (progress <= marks[i + 1] || i === stations.length - 2) {
        const span = Math.max(1e-6, marks[i + 1] - marks[i]);
        const local = clamp01((progress - marks[i]) / span);
        const hold = HOLD[i];
        const leaving = clamp01((local - hold) / (1 - hold));
        target = THREE.MathUtils.lerp(stations[i], stations[i + 1], leaving);
        if (i === 1) aboutFraction = local;
        if (i === 2) journey.work = local;
        if (progress <= marks[i + 1]) break;
      }
    }
    if (progress > marks[2]) aboutFraction = 1;
    if (progress <= marks[2]) journey.work = 0;

    // The points gather into the ring's shell as the camera closes on
    // station 3, and stay gathered from there on.
    journey.gather =
      progress >= marks[2]
        ? 1
        : clamp01((aboutFraction - GATHER_FROM) / (1 - GATHER_FROM));

    // Damped follow, not a hard bind: fast scrolling trails and settles.
    camera.position.z = THREE.MathUtils.damp(
      camera.position.z,
      target,
      DOLLY_DAMPING,
      delta,
    );

    if (drift) {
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
    }

    camera.lookAt(0, 0, camera.position.z - base);

    journey.velocity = THREE.MathUtils.clamp(
      velocityOf.current() / VELOCITY_FULL,
      -1,
      1,
    );

    // The focal plane sits on the lattice while it is flat, and a fixed step
    // ahead of the camera once the strata exist, so whatever station you are
    // at is sharp and the rest falls off.
    let focusWorldZ = THREE.MathUtils.lerp(
      0,
      camera.position.z - FOCUS_AHEAD,
      journey.delaminate,
    );
    // Once the ring is the subject, the focus racks onto whichever plane is
    // centred, so its neighbours fall off through the same coc maths.
    if (journey.gather > 0) {
      focusWorldZ = THREE.MathUtils.lerp(
        focusWorldZ,
        journey.ringCentre.z,
        journey.gather,
      );
    }
    journey.focusDistance = Math.max(1, camera.position.z - focusWorldZ);

    // The pointer, unprojected onto that focal plane.
    if (drift) {
      const ray = new THREE.Vector3(
        pointer.current.x,
        pointer.current.y,
        0.5,
      ).unproject(camera);
      ray.sub(camera.position);
      if (Math.abs(ray.z) > 1e-4) {
        const t = (focusWorldZ - camera.position.z) / ray.z;
        journey.pointer.copy(camera.position).addScaledVector(ray, t);
      }
    }
  });

  return null;
}
