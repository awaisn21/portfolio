"use client";

/**
 * The motion layer.
 *
 * Every animation on this site resolves to a named variant exported from this
 * file. Components import variants by name and pass them to a `motion`
 * element; per CLAUDE.md they never write an inline transition object, and
 * they never invent a duration, easing curve or delay of their own.
 *
 * All values here are transcribed from the Motion table in `docs/design.md`,
 * which is the source of truth. When a value changes there, change it here in
 * the same commit.
 *
 * Reduced motion: every variant has a static twin that resolves to opacity 1,
 * no transform and duration 0. Components do not choose between them by hand —
 * they call `useReducedMotionSafe()`, which returns the correct set for the
 * current user. See the hook at the bottom of this file.
 */

import { useReducedMotion } from "motion/react";
import type { Transition, Variants } from "motion/react";

/* -------------------------------------------------------------------------- */
/* Tokens                                                                     */
/* -------------------------------------------------------------------------- */

type Bezier = [number, number, number, number];

/**
 * Easing curves. Mirrors `--ease-out` and `--ease-inout` in `docs/design.md`.
 *
 * `out` is for anything that arrives and stays: entrances, reveals, the
 * aperture sweep. `inOut` is for state that reverses, so hover-in and
 * hover-out feel symmetrical.
 */
export const easing: { readonly out: Bezier; readonly inOut: Bezier } = {
  out: [0.22, 1, 0.36, 1],
  inOut: [0.65, 0, 0.35, 1],
};

/** Durations in seconds. Mirrors `--dur-micro`, `--dur-element`, `--dur-section`. */
export const duration = {
  /** 180ms — hover, focus, underline. */
  micro: 0.18,
  /** 420ms — a single plate or line arriving. */
  element: 0.42,
  /** 720ms — a section reveal, the aperture opening. */
  section: 0.72,
} as const;

/**
 * Spring used to smooth scroll progress, so the aperture never snaps on a
 * trackpad flick. Pass to `useSpring(scrollYProgress, scrollSpring)`.
 */
export const scrollSpring = {
  stiffness: 120,
  damping: 30,
  mass: 0.4,
} as const;

/** Seconds between two staggered siblings. */
export const STAGGER_STEP = 0.06;

/**
 * The stagger window, counted in children. Past this many siblings the step
 * shrinks rather than the group getting longer — see `staggerFor`.
 */
export const STAGGER_MAX_CHILDREN = 6;

/**
 * Viewport options for every scroll reveal.
 *
 * `once` is what keeps a reveal from replaying when the user scrolls back up,
 * which CLAUDE.md requires; `amount` is how much of the element must be in
 * view before it fires.
 */
export const revealViewport = { once: true, amount: 0.35 } as const;

/* -------------------------------------------------------------------------- */
/* Shared transitions                                                         */
/* -------------------------------------------------------------------------- */

/** Hover, focus and underline changes. Reverses, so it uses `inOut`. */
export const microTransition: Transition = {
  duration: duration.micro,
  ease: easing.inOut,
};

/** One element arriving. */
export const elementTransition: Transition = {
  duration: duration.element,
  ease: easing.out,
};

/** A whole section arriving, and the aperture opening. */
export const sectionTransition: Transition = {
  duration: duration.section,
  ease: easing.out,
};

/** The reduced-motion twin of all three: instant, but still a state change. */
export const instantTransition: Transition = { duration: 0 };

/* -------------------------------------------------------------------------- */
/* Variants — motion                                                          */
/* -------------------------------------------------------------------------- */

/**
 * A line, a plate, a button: rises a short distance as it fades in.
 *
 * Use as a child of `stagger`, or on its own with
 * `initial="hidden" animate="visible"`.
 */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: elementTransition },
};

/**
 * Container variants. Holds no visual state of its own — it exists to time
 * its children, which should each use `fadeUp` or `revealOnScroll`.
 *
 * For a group larger than `STAGGER_MAX_CHILDREN`, prefer `staggerFor(count)`.
 */
export const stagger: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: STAGGER_STEP, delayChildren: 0 },
  },
};

/**
 * A section arriving as the page scrolls to it. Travels further and slower
 * than `fadeUp`, because it moves more mass.
 *
 * Pair with `whileInView="visible"` and `viewport={revealViewport}` so it
 * fires once.
 */
export const revealOnScroll: Variants = {
  hidden: { opacity: 0, y: 40 },
  visible: { opacity: 1, y: 0, transition: sectionTransition },
};

/**
 * Whole-page enter and exit. Opacity only: the page must not slide, or the
 * hero's 3D aperture appears to move twice.
 */
export const pageTransition: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: sectionTransition },
  exit: { opacity: 0, transition: { duration: duration.element, ease: easing.inOut } },
};

/* -------------------------------------------------------------------------- */
/* Variants — reduced motion                                                  */
/* -------------------------------------------------------------------------- */

/*
 * The twins below are what a user who has asked for less motion gets. They are
 * not empty objects: the element still has a `hidden` and a `visible` state, so
 * `whileInView` and `AnimatePresence` keep working and content that is gated
 * behind a reveal still appears. The states just resolve to the same, final,
 * untransformed appearance, instantly.
 */

/** Reduced-motion twin of `fadeUp`. */
export const fadeUpStatic: Variants = {
  hidden: { opacity: 1, y: 0 },
  visible: { opacity: 1, y: 0, transition: instantTransition },
};

/** Reduced-motion twin of `stagger`: siblings arrive together. */
export const staggerStatic: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0, delayChildren: 0 } },
};

/** Reduced-motion twin of `revealOnScroll`. */
export const revealOnScrollStatic: Variants = {
  hidden: { opacity: 1, y: 0 },
  visible: { opacity: 1, y: 0, transition: instantTransition },
};

/** Reduced-motion twin of `pageTransition`. */
export const pageTransitionStatic: Variants = {
  hidden: { opacity: 1 },
  visible: { opacity: 1, transition: instantTransition },
  exit: { opacity: 1, transition: instantTransition },
};

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Container variants sized to the number of children being staggered.
 *
 * `docs/design.md` caps the stagger at six children. Beyond that the step
 * shrinks so the whole group still lands inside the six-child window, instead
 * of the last item waiting on a queue the user can see.
 */
export function staggerFor(count: number): Variants {
  if (count <= 1) return stagger;

  const window = STAGGER_STEP * (STAGGER_MAX_CHILDREN - 1);
  const step =
    count > STAGGER_MAX_CHILDREN ? window / (count - 1) : STAGGER_STEP;

  return {
    hidden: {},
    visible: { transition: { staggerChildren: step, delayChildren: 0 } },
  };
}

/* -------------------------------------------------------------------------- */
/* The hook                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Everything a component needs to animate correctly for the current user.
 *
 * `reduced` is exposed for the cases a variant cannot express — the hero's
 * aperture, for instance, must skip its `useFrame` loop entirely rather than
 * run it with a zero duration.
 */
export interface MotionSet {
  readonly fadeUp: Variants;
  readonly stagger: Variants;
  readonly revealOnScroll: Variants;
  readonly pageTransition: Variants;
  /** Viewport options for scroll reveals. Fires once, at 35% visible. */
  readonly viewport: typeof revealViewport;
  /** Transition for hover and focus changes. Instant under reduced motion. */
  readonly micro: Transition;
  /** Container variants for a known number of staggered children. */
  readonly staggerFor: (count: number) => Variants;
  /** True when the user has asked for reduced motion. */
  readonly reduced: boolean;
}

const fullSet: Omit<MotionSet, "reduced"> = {
  fadeUp,
  stagger,
  revealOnScroll,
  pageTransition,
  viewport: revealViewport,
  micro: microTransition,
  staggerFor,
};

const reducedSet: Omit<MotionSet, "reduced"> = {
  fadeUp: fadeUpStatic,
  stagger: staggerStatic,
  revealOnScroll: revealOnScrollStatic,
  pageTransition: pageTransitionStatic,
  viewport: revealViewport,
  micro: instantTransition,
  staggerFor: () => staggerStatic,
};

/**
 * Returns the motion set matching the user's `prefers-reduced-motion` setting.
 *
 * This is the only way a component should reach a variant. Importing `fadeUp`
 * directly and animating with it ignores the preference, which CLAUDE.md
 * forbids; the bare exports exist so this file can build both sets, and for
 * tests.
 *
 * ```tsx
 * const m = useReducedMotionSafe();
 * <motion.section
 *   variants={m.revealOnScroll}
 *   initial="hidden"
 *   whileInView="visible"
 *   viewport={m.viewport}
 * />
 * ```
 */
export function useReducedMotionSafe(): MotionSet {
  // `useReducedMotion` returns null before the media query has been read on
  // the client, so treat only an explicit `true` as a preference.
  const prefersReduced = useReducedMotion() === true;
  return { ...(prefersReduced ? reducedSet : fullSet), reduced: prefersReduced };
}
