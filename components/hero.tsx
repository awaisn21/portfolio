"use client";

/**
 * The hero.
 *
 * `docs/design.md`: "a full-viewport dark stage: the name set in display type
 * sits centred behind the aperture, the one-line description sits under it at
 * `--text-lead`, and a single primary action — an email link — sits under
 * that; nothing else competes."
 *
 * The section is a two-viewport scroll track with a one-viewport sticky stage
 * inside it. Scrolling the track drives the aperture open; it does not move the
 * copy, pin the page, or change the document height beyond the hero's own two
 * viewports.
 *
 * Copy comes from `lib/content.ts` only. Motion comes from `lib/motion.ts`
 * only — nothing here writes a duration, an easing curve, or a delay.
 */

import { useRef } from "react";
import { motion, useScroll, useSpring } from "motion/react";
import Aperture from "@/components/aperture";
import { profile } from "@/lib/content";
import { scrollSpring, useReducedMotionSafe } from "@/lib/motion";

export default function Hero() {
  const m = useReducedMotionSafe();
  const track = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    target: track,
    offset: ["start start", "end end"],
  });
  // Smoothed so the aperture never snaps on a trackpad flick.
  const progress = useSpring(scrollYProgress, scrollSpring);

  return (
    <section
      ref={track}
      aria-labelledby="hero-name"
      className="relative h-[180svh]"
    >
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden">
        <Aperture progress={progress} />

        {/*
          The key light floods forward as the aperture opens, and `--color-chalk`
          on `--color-sodium` is far under the 4.5:1 floor in `docs/design.md`.
          This is the room's own shadow: `--color-ink` held under the copy so the
          words stay readable at every point in the sweep, fading out well before
          the edges so the light still reaches the frame.
        */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(62% 44% at 50% 50%, color-mix(in oklab, var(--color-ink) 86%, transparent) 0%, color-mix(in oklab, var(--color-ink) 62%, transparent) 52%, transparent 78%)",
          }}
        />

        <motion.div
          variants={m.stagger}
          initial="hidden"
          animate="visible"
          className="relative z-10 mx-auto flex h-full max-w-content flex-col items-center justify-center gap-md px-[var(--gutter)] text-center"
        >
          <motion.h1
            id="hero-name"
            variants={m.fadeUp}
            className="font-display text-display text-balance text-chalk"
          >
            {profile.name}
          </motion.h1>

          <motion.p
            variants={m.fadeUp}
            className="max-w-measure text-lead text-chalk"
          >
            {profile.oneLiner}
          </motion.p>

          <motion.p
            variants={m.fadeUp}
            className="max-w-hero-line text-small text-ash"
          >
            {profile.positioning.text}
          </motion.p>

          <motion.p variants={m.fadeUp} className="mt-sm">
            <a
              href={`mailto:${profile.email}`}
              // `py-sm` rather than `py-xs`: at `--text-meta` the smaller step
              // rendered a 43px-tall control, one pixel under the 44px tap
              // target floor at every viewport. Both values are on the
              // `docs/design.md` spacing scale.
              className="inline-flex items-center rounded-md border border-hairline bg-slate/70 px-md py-sm font-mono text-meta uppercase text-chalk transition-colors duration-[var(--dur-micro)] ease-inout hover:border-sodium hover:text-sodium"
            >
              Email Awais
            </a>
          </motion.p>
        </motion.div>
      </div>
    </section>
  );
}
