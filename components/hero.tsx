"use client";

/**
 * The hero.
 *
 * A full viewport of near-empty room with the name sitting on the bottom-left
 * corner. Every word here is the owner's own, from `docs/content.md`.
 *
 * The two title lines scramble-resolve on mount: each character cycles through
 * random glyphs before locking into place, left to right, like a signal coming
 * in. With JavaScript off or under prefers-reduced-motion the name renders
 * immediately at full opacity -- the scramble is pure enhancement.
 *
 * The point cloud lives in `components/scene-canvas.tsx`, one canvas fixed
 * behind the whole document, so the camera can travel past this section
 * without the context being torn down. This file is type and nothing else.
 */

import { useRef } from "react";
import { gsap, useIsomorphicLayoutEffect } from "@/lib/gsap";

const EYEBROW = "HELLO, I'M";

const TITLE_LINES = ["Awais", "Nadeem"];

const LEAD = "I build and ship complete products, from idea to production.";

const INDEX = [
  { number: "01", name: "About" },
  { number: "02", name: "Selected work" },
  { number: "03", name: "Contact" },
];

/** Characters the scramble cycles through before a letter locks. */
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * Scramble the text of `el` over `duration` ms, resolving left-to-right.
 * Characters lock in sequence; spaces pass through immediately.
 * The returned cancel function stops the loop cleanly on unmount.
 */
function scramble(
  el: HTMLElement,
  target: string,
  duration: number,
): () => void {
  const chars = target.split("");
  const start = performance.now();
  let raf = 0;
  let done = false;

  const tick = (now: number) => {
    if (done) return;
    const progress = Math.min(1, (now - start) / duration);

    const out = chars.map((ch, i) => {
      if (ch === " ") return ch;
      // Each character resolves when its own progress reaches 1.
      // Characters are staggered: char i finishes at roughly (i+1)/n of the total.
      const charProgress =
        (progress - (i / chars.length) * 0.55) / 0.45;
      if (charProgress >= 1) return ch;
      if (charProgress < 0) return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    });

    el.textContent = out.join("");

    if (progress < 1) {
      raf = requestAnimationFrame(tick);
    } else {
      el.textContent = target;
    }
  };

  raf = requestAnimationFrame(tick);
  return () => {
    done = true;
    cancelAnimationFrame(raf);
  };
}

export default function Hero() {
  const rootRef = useRef<HTMLElement>(null);
  const line0Ref = useRef<HTMLSpanElement>(null);
  const line1Ref = useRef<HTMLSpanElement>(null);

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Cancels for the two scramble loops, collected so cleanup can stop them.
    const cancels: Array<() => void> = [];

    const context = gsap.context(() => {
      // Hide both name lines before the scramble begins.
      gsap.set(".hero-line", { opacity: 0 });

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

      tl
        // 1. Eyebrow fades in.
        .from(".hero-eyebrow", { opacity: 0, duration: 0.5 })

        // 2. Reveal lines and fire the scramble.
        .add(() => {
          gsap.set(".hero-line", { opacity: 1 });

          const l0 = line0Ref.current;
          const l1 = line1Ref.current;
          if (!l0 || !l1) return;

          // Clear to empty so the scramble visibly builds from nothing.
          l0.textContent = "";
          l1.textContent = "";

          cancels.push(scramble(l0, TITLE_LINES[0], 950));

          // Second line starts slightly after the first.
          const t = setTimeout(() => {
            cancels.push(scramble(l1, TITLE_LINES[1], 950));
          }, 230);
          cancels.push(() => clearTimeout(t));
        }, "+=0.1")

        // 3. Lead fades up while the name is still resolving.
        .from(".hero-lead", { opacity: 0, y: 10, duration: 0.7 }, "+=0.65")

        // 4. Index fades in last, staggered per item.
        .from(
          ".hero-index li",
          { opacity: 0, y: 8, duration: 0.5, stagger: 0.07 },
          "-=0.3",
        );
    }, root);

    return () => {
      for (const cancel of cancels) cancel();
      context.revert();
    };
  }, []);

  return (
    <section id="intro" className="hero shell" aria-label="Introduction">
      <div className="hero-body">
        <p className="hero-eyebrow">{EYEBROW}</p>

        <h1 className="hero-title">
          {TITLE_LINES.map((line, i) => (
            <span className="hero-line-mask" key={line}>
              <span
                className="hero-line"
                ref={i === 0 ? line0Ref : line1Ref}
              >
                {line}
              </span>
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
