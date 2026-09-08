"use client";

/**
 * Two-layer cursor — dot at native speed, ring at ~8% lerp per frame.
 * The dot tracks 1:1 so it never feels slow; the ring gives the "custom"
 * feel without the lag that makes custom cursors annoying.
 *
 * Hides itself on touch devices (no pointer).
 */

import { useEffect, useRef } from "react";

export default function Cursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    // Don't run on touch-only devices.
    if (!window.matchMedia("(pointer: fine)").matches) return;

    let mx = -100,
      my = -100; // start off-screen
    let rx = -100,
      ry = -100;
    let hovering = false;
    let rafId = 0;

    const onMove = (e: MouseEvent) => {
      mx = e.clientX;
      my = e.clientY;
      // Dot: instant.
      dot.style.transform = `translate(${mx}px, ${my}px)`;
    };

    const onEnter = () => {
      hovering = true;
      dot.classList.add("cursor-dot--hidden");
      ring.classList.add("cursor-ring--hover");
    };

    const onLeave = () => {
      hovering = false;
      dot.classList.remove("cursor-dot--hidden");
      ring.classList.remove("cursor-ring--hover");
    };

    // Attach hover listeners to interactive elements.
    const SELECTOR = "a, button, [data-cursor='hover']";
    const targets = () =>
      document.querySelectorAll<HTMLElement>(SELECTOR);

    const attach = () => {
      for (const el of targets()) {
        el.addEventListener("mouseenter", onEnter);
        el.addEventListener("mouseleave", onLeave);
      }
    };

    // Observe DOM mutations so dynamically-added elements get listeners.
    const observer = new MutationObserver(attach);
    observer.observe(document.body, { childList: true, subtree: true });
    attach();

    // Ring: lerp loop.
    const LERP = 0.1;
    const tick = () => {
      rx += (mx - rx) * LERP;
      ry += (my - ry) * LERP;
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    document.addEventListener("mousemove", onMove);

    return () => {
      document.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(rafId);
      observer.disconnect();
      for (const el of targets()) {
        el.removeEventListener("mouseenter", onEnter);
        el.removeEventListener("mouseleave", onLeave);
      }
    };
  }, []);

  return (
    <>
      <div ref={dotRef} className="cursor-dot" aria-hidden="true" />
      <div ref={ringRef} className="cursor-ring" aria-hidden="true" />
    </>
  );
}
