"use client";

/**
 * The 404.
 *
 * Same room, one flight down: `--ink` base, display type, mono metadata, and
 * the same bordered control the hero uses — a 404 that looks like a different
 * site reads as a 404 on someone else's server.
 *
 * There is no illustration and no oversized "404" glyph. `docs/design.md`
 * spends the site's boldness on the aperture and asks everything else to stay
 * quiet; a decorated error page would be the second thing competing with it.
 *
 * Motion comes from `lib/motion.ts` only. The copy is about the site, not about
 * the owner, so nothing here needs a fact from `docs/content.md`.
 */

import Link from "next/link";
import { motion } from "motion/react";
import SiteFooter from "@/components/site-footer";
import { useReducedMotionSafe } from "@/lib/motion";

export default function NotFound() {
  const m = useReducedMotionSafe();

  return (
    <>
      <main className="flex flex-1 items-center">
        <motion.div
          variants={m.stagger}
          initial="hidden"
          animate="visible"
          className="mx-auto w-full max-w-content px-[var(--gutter)] py-[var(--section-gap)]"
        >
          <motion.p
            variants={m.fadeUp}
            className="font-mono text-meta uppercase text-ash"
          >
            404
          </motion.p>

          <motion.h1
            variants={m.fadeUp}
            className="mt-md font-display text-h2 text-balance text-chalk"
          >
            This page doesn’t exist.
          </motion.h1>

          <motion.p
            variants={m.fadeUp}
            className="mt-md max-w-measure text-lead text-ash"
          >
            The link may be wrong, or the page may have moved. Everything on
            this site is on one page anyway.
          </motion.p>

          <motion.p variants={m.fadeUp} className="mt-xl">
            <Link
              href="/"
              // The hero's control, verbatim: same border, same padding, same
              // hover. `py-sm` keeps it over the 44px tap target floor.
              className="inline-flex items-center rounded-md border border-hairline bg-slate/70 px-md py-sm font-mono text-meta uppercase text-chalk transition-colors duration-[var(--dur-micro)] ease-inout hover:border-sodium hover:text-sodium"
            >
              Go to the home page
            </Link>
          </motion.p>
        </motion.div>
      </main>

      <SiteFooter />
    </>
  );
}
