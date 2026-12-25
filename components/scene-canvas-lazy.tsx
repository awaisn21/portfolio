"use client";

/**
 * The scene, split out of the first load.
 *
 * Three.js and `@react-three/fiber` are about a megabyte of the bundle, and
 * every visitor was paying for them before the page had painted a word, on a
 * phone and in a browser with no WebGL alike. The canvas is already absent
 * from the server render (see `useWebGL` in `components/scene-canvas.tsx`:
 * both the server and the first hydrating render paint nothing), so nothing
 * here changes what the first frame looks like. It only stops the scene's
 * code from blocking the page's own.
 *
 * `ssr: false` is what keeps three out of the server bundle too. This file
 * exists at all because `next/dynamic` with `ssr: false` is a client-only
 * call, and `app/page.tsx` is a server component.
 */

import dynamic from "next/dynamic";

const SceneCanvas = dynamic(() => import("@/components/scene-canvas"), {
  ssr: false,
});

export default function SceneCanvasLazy({ lost = false }: { lost?: boolean }) {
  return <SceneCanvas lost={lost} />;
}
