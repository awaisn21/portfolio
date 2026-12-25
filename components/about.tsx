"use client";

/**
 * Station 2. Four beats, one per stratum, read as the camera passes each layer.
 *
 * Every word is the owner's own, from `docs/content.md`. The beats are real
 * DOM: nothing here is drawn into the canvas, so the section reads normally to
 * a screen reader, a crawler, and a browser with JavaScript off.
 *
 * The timing is the point of the composition: the display line CUTS in at zero
 * frames while the body eases in behind it. A cut and an ease next to each
 * other read as an edit, which is what the timecodes are claiming.
 */

import { useRef } from "react";
import { gsap, ScrollTrigger, useIsomorphicLayoutEffect } from "@/lib/gsap";

interface Beat {
  readonly code: string;
  readonly name: string;
  readonly display: string;
  readonly body: string;
}

const BEATS: readonly Beat[] = [
  {
    code: "00:00:00:00",
    name: "THE ITCH",
    display: "Enrollment ran on Facebook posts.",
    body: "Every semester students dug through comment threads to find out which instructors were worth taking. I decided that was a database problem, not a social one.",
  },
  {
    code: "00:14:22:03",
    name: "LUMSIGHT",
    display: "So I built the thing myself.",
    body: "A structured, searchable review platform for LUMS courses and instructors, designed, built and shipped solo. It now holds 800+ reviews across 500+ courses.",
  },
  {
    code: "00:31:08:19",
    name: "INNOWI",
    display: "Then a company paid me to.",
    body: "I built an ISO partner quoting and e-signature portal end to end, replacing spreadsheet-to-PandaDoc quoting with automated, price-locked contracts. Multi-tenant Postgres, row-level security, immutable price snapshots.",
  },
  {
    code: "00:47:55:00",
    name: "NOW",
    display: "Now I'm building the next one.",
    body: "Orinto is an AI email agent that clears your inbox without you. I'm also running an ecommerce brand and sharpening my foundations in algorithms and ML.",
  },
];

/** Where in the viewport a beat has to cross to be cut in. */
const CROSSING = "top 65%";

export default function About() {
  const rootRef = useRef<HTMLElement>(null);

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // Reduced motion: every beat is already in its final state in the markup,
    // so there is nothing to arrive and no trigger to create.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const triggers: ScrollTrigger[] = [];

    const context = gsap.context(() => {
      for (const beat of gsap.utils.toArray<HTMLElement>(".beat")) {
        const slug = beat.querySelector(".beat-slug");
        const display = beat.querySelector(".beat-display");
        const body = beat.querySelector(".beat-body");
        if (!slug || !display || !body) continue;

        // Opacity, not autoAlpha: autoAlpha also sets visibility: hidden,
        // which takes the beat out of the accessibility tree until it has been
        // scrolled to. The copy has to stay readable to a screen reader
        // whether or not anyone has scrolled past it.
        gsap.set([slug, display], { opacity: 0 });
        gsap.set(body, { opacity: 0, y: 18 });

        triggers.push(
          ScrollTrigger.create({
            trigger: beat,
            start: CROSSING,
            once: true,
            onEnter: () => {
              // The cut: zero duration, no ease, no fade.
              gsap.set([slug, display], { opacity: 1 });
              // The ease, behind it.
              gsap.to(body, {
                opacity: 1,
                y: 0,
                duration: 0.9,
                ease: "power3.out",
                delay: 0.08,
              });
            },
          }),
        );
      }
    }, root);

    return () => {
      for (const trigger of triggers) trigger.kill();
      context.revert();
    };
  }, []);

  return (
    <section id="about" className="shell about" aria-label="About" ref={rootRef}>
      {BEATS.map((beat) => (
        <article className="beat" key={beat.code}>
          <p className="beat-slug">
            <span className="beat-code">{beat.code}</span>
            <span className="beat-name">{beat.name}</span>
          </p>
          <h2 className="beat-display">{beat.display}</h2>
          <p className="beat-body">{beat.body}</p>
        </article>
      ))}
    </section>
  );
}
