# Design plan — Phase 1 (revamp)

Source of truth for every colour, type, spacing and motion value in this site.
Nothing here may be overridden in a component: tokens live in `app/globals.css`
and components consume them by name.

This document replaces the previous plan (the "aperture": a violet-cast
near-black room, a warm sodium key light, a cool cobalt rim, 14px radii,
Bricolage Grotesque + Geist, `@react-three/fiber` slats). That direction was
abandoned before Phase 1; the components that implemented it are gone from the
tree and the reasoning is in `docs/decisions.md`.

Brief, restated in one line: **two colours, one enormous name, and a scroll
that behaves like an instrument.**

---

## Palette

Two values. There is no third colour, no gradient and no shadow anywhere on
this site.

| Token | Hex | Role |
| --- | --- | --- |
| `--ink` | `#0B0B0B` | The page. The only background. |
| `--paper` | `#E8E4DC` | Everything else. |

Every other tone is an opacity of `--paper`, and there are four of them:

| Token | Value | Used for |
| --- | --- | --- |
| `--o-display` | `1.0` | The name. Nothing else earns full strength. |
| `--o-body` | `0.7` | Body copy, the lit part of the rail, the index numbers. |
| `--o-label` | `0.4` | Mono labels, the eyebrow, the index names. |
| `--o-rule` | `0.18` | The rail's unlit track, the skip link's border. |
| `--o-rail-label` | `0.45` | The rail's own section name, the one tone between label and body. |

The mixes are written once, in `app/globals.css`, as `--paper-quiet` (0.7),
`--paper-faint` (0.4) and `--paper-rule` (0.18). No component mixes its own.

Radius: **zero, everywhere.** The `--radius-*` namespace is removed from the
Tailwind theme so there are no `rounded-*` utilities to reach for, and a base
rule sets `border-radius: 0` on every element. Nothing on this site is round.

---

## Type

**Display — Archivo, weight 800** (`next/font/google`, `--font-display`). A
tight grotesque that holds together at 13.5vw. Used for the name and nothing
else in Phase 1.

**Body — Inter, weights 400 and 500** (`--font-body`). Quiet on purpose. The
name carries the personality; body copy should read as though nobody designed
it.

**Metadata — JetBrains Mono, weight 400** (`--font-mono`). The eyebrow, the
index, the rail label, the skip link. Uppercase, tracked `+0.14em`.

All three are self-hosted by `next/font` and exposed as CSS variables from
`app/layout.tsx`. There are no font links in `<head>`.

### Scale

Fluid only. There is no fixed px font size in the stylesheet, and
`tests/site.spec.ts` asserts it.

| Token | Value | Line height | Tracking | Face |
| --- | --- | --- | --- | --- |
| `--text-display` | `clamp(3rem, 15vw, 16rem)` | `0.82` | `-0.045em` | Display |
| `--text-lead` | `clamp(1rem, 1.5vw, 1.25rem)` | `1.45` | — | Body |
| `--text-meta` | `clamp(0.6875rem, 0.75vw, 0.8125rem)` | — | `+0.14em` | Mono |

Measure for the lead line is capped at `34ch`.

### Space

Three fluid steps, so spacing scales with the type rather than stepping at
breakpoints:

`--edge: clamp(1rem, 3.2vw, 3rem)` · `--gap-sm: clamp(0.75rem, 1.2vw, 1rem)` ·
`--gap-md: clamp(1.25rem, 2.4vw, 2rem)`

From 768px up, the page's left padding is `--rail-w + --edge` so no content
sits under the rail.

---

## Layout

One page, one column, read top to bottom. A 60px rail is pinned to the left
edge for the whole document; under 768px it collapses to a 2px bar across the
top and the page runs full width. The hero is a full `100svh` of empty room
with everything pushed into the bottom-left corner: a mono eyebrow, the name at
`--text-display` across three lines, and one line of body copy under it. The
bottom-right corner carries a mono index of the three sections below, hidden
under 768px where there is no room for it. Behind the type sits `#hero-canvas`,
an absolutely-positioned stage at z-index 0 holding the point field.

Below the hero, Phase 1 leaves three empty full-viewport sections — `about`,
`work`, `contact` — each with an `aria-label`, so the document outline and the
rail's tracking are settled before Phase 2 fills them.

The page's only real navigation is a skip link, which is the first focusable
element and is off-screen until it takes focus. The rail is `aria-hidden`.

Numbered markers **are** used, once, in the hero index (`01 About / 02 Selected
work / 03 Contact`). This is the one place the content is genuinely a sequence:
it is the reading order of the page below, and the rail fills in that same
order as you scroll.

---

## Signature

**The point field: chaos to structure.** Behind the name is a cloud of 24,000
points (9,000 under 768px) that begins as unstructured scatter inside a
14 x 8 x 6 box and resolves, as the hero scrolls, into an evenly spaced
200 x 120 lattice tilted 12 degrees on X and 4 on Y — a table read at an
angle, not a starfield. One `THREE.Points`, one draw call, one shader.

The two supporting parts of the signature are the name at viewport scale, and
the rail that measures the page.

The name is set at `13.5vw` — wide enough that at every viewport it is the
first and only thing in the room, sitting on the floor of the screen rather
than centred in it. It arrives on load: each line rises out of its own
overflow-hidden wrapper from `yPercent 110` to `0`, staggered by `0.08s` on
`power3.out`, so the page assembles itself from the bottom up.

The rail is the counterweight. A 1px line inset `6vh` top and bottom, at 0.18
opacity, with a lit segment whose length is the document's scroll progress, and
the current section's name set in mono and rotated to read up the page. It is
the only piece of chrome on the site, it never moves, and it is the reason the
site needs no header.

Why this and not something else: the brief in `docs/content.md` asks for a site
that feels like it is welcoming you in and for the best scrolling a visitor has
had on a portfolio. Two colours and one enormous name is the welcome; Lenis
driven off GSAP's ticker, with the rail as its readout, is the scroll.

This is where the boldness is spent. Everything else stays quiet.

---

## Motion

GSAP + ScrollTrigger, with Lenis for smoothing. `lib/gsap.ts` registers
ScrollTrigger once and is the only place components import GSAP from.

| Value | Used for |
| --- | --- |
| `yPercent 110 → 0`, `1.1s`, `power3.out`, stagger `0.08` | The three hero lines, on mount |
| `0.2s` (0.1 out, 0.1 in), linear | The rail's section-name swap |
| `uProgress 0 → 1`, `scrub: 1`, `#intro` `top top` → `35% top` | The point field resolving |
| Lenis `lerp 0.1`, `smoothWheel` | The scroll itself |

Rules:
- Lenis never runs its own rAF loop. `autoRaf` is off, `gsap.ticker` advances
  it, `lenis.on('scroll', ScrollTrigger.update)` closes the loop, and
  `gsap.ticker.lagSmoothing(0)` keeps the clock real-time. Two loops for one
  page is one too many.
- Scroll progress comes from a **single** ScrollTrigger, `start: 0`,
  `end: 'max'`. Section names come from one short trigger per section, crossing
  at 55% of the viewport.
- Every ScrollTrigger and every `gsap.ticker` callback is removed on unmount.
- Under `prefers-reduced-motion: reduce`: Lenis is not instantiated at all, no
  ScrollTrigger is created, and every element renders in its final state. The
  hero's start state is set in a layout effect rather than in CSS, so the
  server-rendered markup is already the finished composition — with JavaScript
  off, or under reduced motion, nothing is hidden and nothing has to arrive.

---

## Focus

One indicator, site-wide: `outline: 2px solid var(--paper)`, `outline-offset:
4px`, on `:focus-visible`. Nothing sets `outline: none` without putting an
equivalent back. `tests/site.spec.ts` focuses every focusable element on the
page and fails if any of them has no ring.

---

## Constraint check

Checked against the three banned defaults in `CLAUDE.md`.

- **(a) Cream + high-contrast serif + terracotta** — no. Dark base, no serif
  anywhere, no terracotta.
- **(b) Near-black + one acid-green or vermilion accent** — no. There is no
  accent at all. The palette is two values and the entire tonal range is
  opacity of one of them, which is the opposite move from stamping a bright
  hue on buttons and headings.
- **(c) Broadsheet layout with hairline rules and zero border-radius** — this
  is the one to be honest about. The radius **is** zero and there **is** a
  hairline, both specified directly by the site's owner, so the site is not
  free to revise them. What it does avoid is the broadsheet: there is no
  multi-column grid, no rules between sections, no rule used as decoration.
  The single hairline on the page is an instrument — it reports scroll position
  and section — and the separation between sections is done with a full
  viewport of empty space, not with lines.

Boldness is spent in exactly one place: the name and the rail that answers it.

---

## The point field

One `THREE.Points`, `components/point-field.tsx`, shaders in `shaders/`.

- **Geometry.** `aScatter` (random in a 14 x 8 x 6 box), `aLattice` (the regular
  grid), `aDelay` and `aSeed` (both 0..1 random). `position` and `aScatter` are
  the same buffer under two names.
- **Vertex.** `d` is the point's own progress, offset by `aDelay` so points do
  not arrive together, eased with a smoothstep; position is `mix(aScatter,
  aLattice, d)`. A drift of amplitude `0.09` keeps the scatter alive before any
  scroll and falls to zero as `d` reaches 1. `gl_PointSize` divides by
  `-mvPosition.z` and multiplies by the device pixel ratio, so a point is the
  same size in CSS pixels on a 1x and a 2x screen.
- **Fragment.** A round point via `smoothstep` on the distance from
  `gl_PointCoord`'s centre. Colour is `--paper`, read from this stylesheet at
  runtime rather than written into the shader. Alpha runs 0.30 scattered to
  0.75 resolved and is cut to a quarter at the far edge of the depth range.
  Normal blending, `depthWrite: false`. No additive blending, no bloom, no
  postprocessing: glow is banned, and a second bold element would be wrong.
- **Budget.** `dpr [1, 2]`, `antialias: false`, `powerPreference:
  'high-performance'`. Under 768px: 9,000 points and `dpr` capped at 1.5. The
  render loop stops when the hero leaves the viewport and the geometry is
  disposed on unmount.
- **Reduced motion.** The lattice renders resolved, once, and the loop stops.
  No scatter, no drift, no scroll binding, and never a blank canvas.
- **Contrast.** Measured over the resolved lattice at 1440: the h1 is 13.6:1
  (15.5:1 on bare ink) and the lead line 6.8:1 (7.8:1). The cloud is not
  allowed to cost the h1 its contrast; if it ever does, the answer is lower
  alpha, never a scrim.

---

## Notes for later phases

- Phase 3 fills About, Selected work and Contact. They inherit the two-colour
  rule: whatever is drawn is `--ink` and `--paper` and nothing else.
- `app/icon.svg` and `app/favicon.ico` still carry the abandoned aperture mark
  and its hex values. They are the only files on the site off this palette; see
  `docs/blocked.md`.
- The Open Graph card was written against the abandoned palette and has been
  removed rather than half-ported. See `docs/blocked.md`.
- About, Selected work and Contact are empty stubs. Their copy comes from
  `docs/content.md` and nowhere else, and two project links and the About bio
  are still missing there.
