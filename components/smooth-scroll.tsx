"use client";

/**
 * Lenis, driven by GSAP's ticker.
 *
 * Two rAF loops for one page is one too many: if Lenis runs its own loop it
 * can update scroll position after ScrollTrigger has already read it that
 * frame, and every scroll-bound animation lags by a frame. So `autoRaf` is
 * off and GSAP's ticker is the single clock — Lenis reports scroll, GSAP
 * advances Lenis, ScrollTrigger updates from Lenis.
 *
 * Under `prefers-reduced-motion` Lenis is not instantiated at all. Smoothing
 * is inertia the reader did not ask for, and Lenis's own reduced-motion mode
 * still keeps scroll on the main thread; native scrolling is the correct
 * answer, so this component simply renders its children.
 */

import { useEffect, type ReactNode } from "react";
import Lenis from "lenis";
import { gsap, ScrollTrigger } from "@/lib/gsap";

/** GSAP's default lag smoothing, restored on unmount. */
const LAG_THRESHOLD = 500;
const LAG_ADJUSTED = 33;

export default function SmoothScroll({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, autoRaf: false });

    const onScroll = () => ScrollTrigger.update();
    lenis.on("scroll", onScroll);

    const onLoad = () => ScrollTrigger.refresh();

    // The ticker reports seconds; Lenis wants milliseconds.
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);

    // Lag smoothing skips time to catch up after a stall, which makes Lenis
    // jump. The ticker is Lenis's clock now, so it has to run in real time.
    gsap.ticker.lagSmoothing(0);

    // Triggers created during layout measured a page whose fonts and images
    // had not landed yet. One refresh once everything has settled puts every
    // start position where the reader will actually meet it.
    const settle = window.setTimeout(() => ScrollTrigger.refresh(), 300);
    window.addEventListener("load", onLoad);

    return () => {
      window.clearTimeout(settle);
      window.removeEventListener("load", onLoad);
      lenis.off("scroll", onScroll);
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(LAG_THRESHOLD, LAG_ADJUSTED);
      lenis.destroy();
    };
  }, []);

  return <>{children}</>;
}
