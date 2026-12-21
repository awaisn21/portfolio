# Portfolio

My personal site. The whole page is one 3D scene, and scrolling moves the camera through it.

**[awaisnadeem.vercel.app](https://awaisnadeem.vercel.app)**

## How it works

- **One scene, no jumps.** The dust cloud in the opening section turns into the project gallery further down.
- **Custom shaders.** The point field runs on the GLSL in `shaders/`.
- **Generated sound.** The background audio is made in the browser, not played from a file. It reacts to scrolling and stays off until you turn it on.
- **A separate mobile layout.** Phones get a swipeable card stack instead of the 3D ring.

## Built with

Next.js, TypeScript, React Three Fiber, GSAP, Lenis, Tailwind CSS, Playwright

## Run it

```
npm install
npm run dev
```

Then open `http://localhost:3000`.

To type-check, lint, build and run the browser tests:

```
bash scripts/verify.sh
```

## Where things are

```
app/                page, metadata, global styles
components/         sections and the 3D scene
shaders/            GLSL
lib/                audio, scroll setup, design tokens
tests/              Playwright tests for phone, tablet and desktop
docs/design.md      design system
docs/decisions.md   why things were built this way
```
