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
 * The point cloud is no longer mounted here. It lives in
 * `components/scene-canvas.tsx`, one canvas fixed behind the whole document,
 * so the camera can travel past this section without the context being torn
 * down. This file is type and nothing else.
 */

import { useRef } from "react";
import { gsap, useIsomorphicLayoutEffect } from "@/lib/gsap";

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
