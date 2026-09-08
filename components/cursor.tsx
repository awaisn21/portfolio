"use client";

/**
 * Single-ring cursor — moves at native speed (no lerp), scales on hover.
 * No trailing dot. No lag. Hides on touch devices.
 */

import { useEffect, useRef } from "react";

export default function Cursor() {
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ring = ringRef.current;
    if (!ring) return;

    if (!window.matchMedia("(pointer: fine)").matches) return;

    const onMove = (e: MouseEvent) => {
      ring.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    };

    const onEnter = () => ring.classList.add("cursor-ring--hover");
    const onLeave = () => ring.classList.remove("cursor-ring--hover");

    const SELECTOR = "a, button, [data-cursor='hover']";
    const targets = () => document.querySelectorAll<HTMLElement>(SELECTOR);

    const attach = () => {
      for (const el of targets()) {
        el.addEventListener("mouseenter", onEnter);
        el.addEventListener("mouseleave", onLeave);
      }
    };

    const observer = new MutationObserver(attach);
    observer.observe(document.body, { childList: true, subtree: true });
    attach();

    document.addEventListener("mousemove", onMove);

    return () => {
      document.removeEventListener("mousemove", onMove);
      observer.disconnect();
      for (const el of targets()) {
        el.removeEventListener("mouseenter", onEnter);
        el.removeEventListener("mouseleave", onLeave);
      }
    };
  }, []);

  return <div ref={ringRef} className="cursor-ring" aria-hidden="true" />;
}
