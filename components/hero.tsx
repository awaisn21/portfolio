"use client";

/**
 * The hero.
 *
 * A full viewport of near-empty room with the name sitting on the bottom-left
 * corner. Every word here is the owner's own, from `docs/content.md`.
 *
 * The two title lines rise out of their own overflow-hidden wrappers on mount.
 * Their start state is set in a layout effect rather than in CSS, so the server
 * -rendered markup is already the finished composition: with JavaScript off, or
 * under `prefers-reduced-motion`, nothing is hidden and nothing has to arrive.
 *
 * `#hero-canvas` is the stage the point cloud is mounted into. It sits behind
 * the type at z-index 0 and is decorative, so it is hidden from assistive tech.
 */

import { useRef } from "react";
import dynamic from "next/dynamic";
import { gsap, useIsomorphicLayoutEffect } from "@/lib/gsap";

/**
 * The point cloud is client-only: `ssr: false` keeps three and R3F out of the
 * server render entirely, so the hero's markup is the same with or without it.
 */
const HeroCanvas = dynamic(() => import("@/components/hero-canvas"), {
  ssr: false,
});

const EYEBROW = "CS @ LUMS / LAHORE, PAKISTAN";

const TITLE_LINES = ["Muhammad", "Awais", "Nadeem"];

const LEAD = "I ship complete products end to end, not class assignments.";

const INDEX = [
  { number: "01", name: "About" },
  { number: "02", name: "Selected work" },
  { number: "03", name: "Contact" },
];

const RISE = {
  yPercent: 110,
  duration: 1.1,
  ease: "power3.out",
  stagger: 0.08,
};

export default function Hero() {
  const rootRef = useRef<HTMLElement>(null);

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const context = gsap.context(() => {
      gsap.from(".hero-line", RISE);
    }, root);

    return () => context.revert();
  }, []);

  return (
    <section id="intro" className="hero shell" aria-label="Introduction">
      <div id="hero-canvas" className="hero-canvas" aria-hidden="true">
        <HeroCanvas />
      </div>

      <div className="hero-body">
        <p className="hero-eyebrow">{EYEBROW}</p>

        <h1 className="hero-title">
          {TITLE_LINES.map((line) => (
            <span className="hero-line-mask" key={line}>
              <span className="hero-line">{line}</span>
            </span>
          ))}
        </h1>

        <p className="hero-lead">{LEAD}</p>
      </div>

      <div className="hero-foot">
        <ol className="hero-index">
          {INDEX.map((entry) => (
            <li key={entry.number}>
              <span className="hero-index-num">{entry.number}</span>
              {entry.name}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
