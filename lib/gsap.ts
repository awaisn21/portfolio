/**
 * The single place GSAP is configured.
 *
 * ScrollTrigger is registered exactly once, on the client only: importing the
 * plugin on the server is harmless, but registering it there touches `window`
 * through GSAP's DOM detection. Modules are evaluated once per runtime, so the
 * guard below is also the "register once" guarantee.
 *
 * Components import `gsap` and `ScrollTrigger` from here rather than from the
 * package, so there is no way to use ScrollTrigger without the registration.
 */

import { useEffect, useLayoutEffect } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

/**
 * `useLayoutEffect` in the browser, `useEffect` on the server.
 *
 * Entrance animations set their start state before the browser paints, which
 * is what `useLayoutEffect` is for; React warns if it runs during SSR, so the
 * server gets the no-op `useEffect` instead.
 */
export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export { gsap, ScrollTrigger };
