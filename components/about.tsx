"use client";

/**
 * About.
 *
 * `docs/design.md`: "**About** follows as a single measured column of body copy
 * over the bare `--ink` base — the quietest moment on the page, deliberately,
 * after the work."
 *
 * So: no panel, no border, no second accent. One heading, one column of copy
 * capped at `--measure`, and one mono line for what is in flight.
 *
 * Copy comes from `lib/content.ts` only. Motion comes from `lib/motion.ts`
 * only — nothing here writes a duration, an easing curve or a delay.
 */

import { motion } from "motion/react";
import { about } from "@/lib/content";
import { useReducedMotionSafe } from "@/lib/motion";

export default function About() {
  const m = useReducedMotionSafe();

  return (
    // Arrives on mount rather than on `whileInView`, for the reason recorded on
    // the work section: an IntersectionObserver reports the state an element is
    // in, not the states it passed through, so anything jumped over — by an
    // anchor, by a restored scroll position, or by Chromium's fullPage
    // screenshot, which does not scroll — stays at opacity 0 for good.
    <motion.section
      id="about"
      aria-labelledby="about-heading"
      variants={m.stagger}
      initial="hidden"
      animate="visible"
      className="mx-auto w-full max-w-content px-[var(--gutter)] py-[var(--section-gap)]"
    >
      <motion.h2
        id="about-heading"
        variants={m.fadeUp}
        className="font-display text-h2 text-chalk"
      >
        About
      </motion.h2>

      <motion.p
        variants={m.fadeUp}
        className="mt-xl max-w-measure text-lead text-chalk"
      >
        {about.bio.text}
      </motion.p>

      <motion.dl
        variants={m.fadeUp}
        className="mt-lg grid gap-3xs sm:grid-cols-[var(--spacing-2xl)_1fr] sm:gap-sm"
      >
        <dt className="font-mono text-meta uppercase text-ash">Currently</dt>
        <dd className="max-w-measure font-mono text-small text-ash">
          {about.currentlyWorkingOn}
        </dd>
      </motion.dl>
    </motion.section>
  );
}
