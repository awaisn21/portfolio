"use client";

/**
 * The rail — a scroll indicator on the left edge.
 *
 * Decorative, and marked `aria-hidden`: it reports where you are, which a
 * screen reader already knows from the landmarks. The page's only real
 * navigation is the skip link in `app/page.tsx`.
 *
 * Geometry lives in `app/globals.css` (`.rail`, `.rail-track`, `.rail-fill`,
 * `.rail-label`), including the swap to a 2px bar across the top under 768px.
 * This file owns only the two things that need the scroll position: the fill
 * length and the section name.
 */

import { useRef } from "react";
import { gsap, ScrollTrigger, useIsomorphicLayoutEffect } from "@/lib/gsap";

/**
 * The sections the rail tracks, in document order. Ids match the sections
 * rendered by `app/page.tsx`; a name is a label for a region of this page, not
 * a claim about the owner.
 */
const SECTIONS = [
  { id: "intro", name: "Intro" },
  { id: "about", name: "About" },
  { id: "work", name: "Selected work" },
  { id: "contact", name: "Contact" },
] as const;

/** Half of the 0.2s swap: out, change the word, back in. */
const HALF_SWAP = 0.1;

/** Where in the viewport a section has to cross to become the current one. */
const CROSSING = "55%";

export default function Rail() {
  const fillRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useIsomorphicLayoutEffect(() => {
    // Reduced motion: no ScrollTrigger at all. The rail stays in the state the
    // server rendered — the track drawn, the first section named.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const fill = fillRef.current;
    const label = labelRef.current;
    if (!fill || !label) return;

    const triggers: ScrollTrigger[] = [];

    // Progress. One trigger for the whole document; `--rail-p` scales the fill
    // along the track on desktop and across the bar on mobile, so the axis is
    // the stylesheet's business rather than this file's.
    triggers.push(
      ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: (self) => {
          fill.style.setProperty("--rail-p", self.progress.toFixed(4));
        },
      }),
    );

    // The name. The label's 0.45 opacity is set in CSS on the wrapper; this
    // tween runs on the inner span, so the number stays in one place.
    let current: string = SECTIONS[0].name;
    let swap: ReturnType<typeof gsap.timeline> | null = null;

    const show = (name: string) => {
      if (name === current) return;
      current = name;
      swap?.kill();
      swap = gsap
        .timeline()
        .to(label, { opacity: 0, duration: HALF_SWAP, ease: "none" })
        .call(() => {
          label.textContent = name;
        })
        .to(label, { opacity: 1, duration: HALF_SWAP, ease: "none" });
    };

    for (const section of SECTIONS) {
      const element = document.getElementById(section.id);
      if (!element) continue;
      triggers.push(
        ScrollTrigger.create({
          trigger: element,
          start: `top ${CROSSING}`,
          end: `bottom ${CROSSING}`,
          onEnter: () => show(section.name),
          onEnterBack: () => show(section.name),
        }),
      );
    }

    return () => {
      swap?.kill();
      for (const trigger of triggers) trigger.kill();
    };
  }, []);

  return (
    <div className="rail" aria-hidden="true">
      <div className="rail-track" />
      <div className="rail-fill" ref={fillRef} />
      <span className="rail-label">
        <span className="rail-label-text" ref={labelRef}>
          {SECTIONS[0].name}
        </span>
      </span>
    </div>
  );
}
