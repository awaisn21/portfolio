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

Two values. There is no gradient and no shadow anywhere on this site.

| Token | Hex | Role |
| --- | --- | --- |
| `--ink` | `#0B0B0B` | The page. The only background. |
| `--paper` | `#E8E4DC` | Everything else. |

Colour exists in exactly two places, and nowhere else: the four project plates,
which carry about 30% of their original saturation, and the hero's practical
light. Both are bounded regions that publish their own screen footprint, and
`tests/site.spec.ts` holds every pixel outside them to the ink-paper line.

| Token | Hex | Role |
| --- | --- | --- |
| `--lamp` | `#FDF2D2` | The peak, at the slit itself. |
| `--lamp-wash` | `#CDA672` | The spill, 14px out. |
| `--lamp-wall` | `#674F37` | The plateau: a wall catching light. |
| `--lamp-mid` | `#231912` | Past the wall. |
| `--lamp-pool` | `#110F0B` | Almost gone. |
| `--lamp-ambient` | `#0B0A07` | The unlit room. |

These are measured from a reference image rather than chosen, and they are the
only near-white on the site. The About beats, the rail, the grain, contact and
the 404 all stay two-tone.

Every other tone is an opacity of `--paper`, and there are four of them:

| Token | Value | Used for |
| --- | --- | --- |
| `--o-display` | `1.0` | The name. Nothing else earns full strength. |
| `--o-body` | `0.7` | Body copy, the lit part of the rail, the index numbers. |
| `--o-label` | `0.6` | Mono labels, the eyebrow, the index names, the beat slugs. |
| `--o-rule` | `0.18` | The rail's unlit track, the skip link's border. |
| `--o-rail-label` | `0.6` | The rail's own section name. |

The mixes are written once, in `app/globals.css`, as `--paper-quiet` (0.7),
`--paper-faint` (0.6) and `--paper-rule` (0.18). No component mixes its own.

`--o-label` was 0.4 through Phase 1 and 2. Measured, that put every mono label
at 3.2:1 on bare `--ink`, under the 4.5:1 AA floor for text that size, before
the cloud or the grain were in front of it. It is 0.6 now, and the hierarchy
below `--o-body` is carried by size and tracking rather than by tone.
`tests/site.spec.ts` measures every visible text element against what is
actually painted behind it, cloud and grain included, rather than trusting the
token.

Radius: **zero, everywhere.** The `--radius-*` namespace is removed from the
Tailwind theme so there are no `rounded-*` utilities to reach for, and a base
rule sets `border-radius: 0` on every element. Nothing on this site is round.

---

## Type

**Display — Archivo** (`next/font/google`, `--font-display`), at 600 for the
name and 800 for the About beats and the work card headings. Both weights are
loaded because both are used. The name was 800 with `-0.045em` of tracking and
is 600 with `-0.025em`: a lighter weight needs less negative tracking to look
correct, and at this size the heavier one was closing up.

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
| `--text-display` | `clamp(3rem, 15vw, 16rem)` | `0.82` | `-0.025em` | Display |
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

**One canvas, one page, four stations.** The scene is a single fixed canvas at
z-index 0, mounted once in `app/page.tsx` and alive for the entire visit; the
page's own content sits above it at z-index 10 and stays real DOM. Nothing is
drawn into WebGL that a screen reader or a crawler needs to read. Lenis and
GSAP remain the scroll authority: the camera reads a scrubbed ScrollTrigger and
never drives scroll, and there is no `ScrollControls` anywhere.

One page, one column, read top to bottom. A 60px rail is pinned to the left
edge for the whole document; under 768px it collapses to a 2px bar across the
top and the page runs full width. The hero is a full `100svh` of empty room
with everything pushed into the bottom-left corner: a mono eyebrow, the name at
`--text-display` across three lines, and one line of body copy under it. The
bottom-right corner carries a mono index of the three sections below, hidden
under 768px where there is no room for it. Behind the type sits `#hero-canvas`,
an absolutely-positioned stage at z-index 0 holding the point field.

Below the hero, **About** is four beats, each holding a full viewport so the
camera passes exactly one stratum per beat: a mono timecode and name, a display
line, and a paragraph of body copy. **Selected work** is four project planes in
a coverflow ring at station 3, with the card copy in the DOM beneath it and a
letterbox closing in as the section arrives. `contact` is still an empty
full-viewport section with an `aria-label`. The camera travels to its station
and finds open space, which is the intended state until it is built.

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

## Mars

The planet behind the dust in the hero: `components/hero-mars.tsx`. The surface
is Ridgeline's landing globe, repainted in ink, amber and paper. It is drawn
before the point field and shares nothing with it. It rises with the scroll,
fades out before About, and stands still under reduced motion.

---

## The practical light

A narrow slit of light through a gap in a dark room, at 78% of the frame's
width: `components/hero-lamp.tsx` and `shaders/hero-lamp.*.glsl`. Real geometry
rather than a gradient over the scene, so the camera's own drift moves it and
the point field can be lit from the same position.

**The falloff is measured, and it is asymmetric.** That asymmetry is the whole
reason it reads as light through a gap rather than as a glow. Left of the slit
the light spills onto a wall: 242 at the slit, 206 at 6px, 171 at 14, 118 at
30, then a **plateau** holding around 80 from 60px to 110px, which is the wall
catching it rather than a smooth gradient, then away to ambient by 460px. Right
of the slit it is occluded by the edge and gone inside 60px: 64, 42, 26, 12.
Pure inverse square reproduces neither the plateau nor the hard edge.

Two surfaces carry it, both geometry: a back wall the wash lands on, which is
what produces the plateau, and a floor with a pool where the beam lands. The
floor carries its own alpha so its unlit part cannot paint over the wash
behind it.

- **A shaft, not a blob.** The gap edge is hard and everything left of it falls
  away exponentially, mid shaft to near black inside roughly 14% of the frame's
  width. A slower gradient reads as a glow effect rather than as light past a
  door. Pool through mid to core, so the hot colour only appears where the
  light is strongest.
- **It is sized from the frame, not in world units.** A lamp fixed in world
  space sits entirely off a narrow frame: at 375 the numbers that frame it at
  1440 put the whole shaft past the right edge, leaving warm dust with no
  visible source, which reads as a colour cast rather than as a light.
- **The field takes the tint, and only the tint.** In the fragment stage,
  inverse square from the source: `lit = 1 / (1 + d * d * falloff)`, and the
  colour is `mix(paper, lamp, lit * 0.85)`. At `lit = 0` a point is exactly
  `--paper`, unchanged. Alpha lifts by at most 1.15x and size does not change
  at all: colour does the work, not brightness. A point nearer the camera than
  the source catches a rim, one behind it stays dark. No bloom, no
  postprocessing, no additive blending.
- **The density is in the buffer, not in the alpha.** The field is 14,400
  points rather than 24,000, and the scatter is drawn from a distribution three
  times denser at the lit edge of the box than at the far one, sampled through
  the inverted CDF of a linear density so the gradient is smooth with no
  banding and no seam. A particle either exists or it does not.
- **It belongs to the hero.** Its strength is zero from the moment the camera
  leaves station 1, which is what keeps colour out of the About strata and the
  work ring's shell. A test scrolls into the About beats and asserts both that
  no lit region is published and that every pixel there is on the line.
- **Under reduced motion** it renders static at full strength: no flicker, no
  drift, no animation of any kind.

Measured with the lamp at full strength: every text element still clears AA
against what is actually painted behind it, and the main thread costs 0.4ms at
the 95th percentile idle and 0.3ms while scrubbing the hero, against a 16.7ms
budget.

---

## Sound

`lib/ambience.ts` is a procedural bed: no files, no library, nothing fetched. A
drone of four detuned triangle voices (A1, E2, A2 and one colour tone at B2)
and a bed of pink noise, both behind one low-pass. That filter is the only
parameter that moves, and it is driven by scroll depth: 180Hz at the top of the
page, 2600Hz at the bottom, so the piece opens as the reader descends. The ring
settling on a new card plays one short tick through the same filter, so it
belongs to the room. Master gain is 0.11: it sits under a page, it does not
perform.

`components/sound-toggle.tsx` sits in the top right: a play triangle and the
word SOUND when muted, a four bar equaliser and SOUND ON when playing. Both
marks are always in the DOM and cross-fade over 200ms, so the control never
swaps or resizes under the cursor. The label is mono uppercase, the same
treatment as the rail's own, and it is clipped away under 768px where the icon
carries it alone; the 44px target does not shrink with it. Four bars alone read
as a menu or an overflow control, which is why there is a play mark now.

On a first visit only there is also an invitation across the hero: a mono line
reading TAP ANYWHERE TO TURN ON SOUND, or TAP FOR SOUND under 768px, fading in
two and a half seconds after the page settles and pulsing slowly between 30%
and 50%. Under it is a transparent catcher that turns the sound on from a tap
anywhere in the hero, or from Enter or Space when nothing is focused.

The catcher sits above the page's content so it can be tapped anywhere, and
below the skip link, the toggle and every other control, so a click on a real
thing reaches that thing. It goes inert the instant the hero leaves the frame,
so it can never take a ring drag, and it unmounts entirely once used: it exists
once per visit and the choice is remembered. Anything that is not a clean tap
is ignored — more than 8px between down and up was a drag or a text selection,
and starting audio on either is indistinguishable from autoplay to the person
doing it. Skipped entirely under reduced motion: no pulse, no catcher, the
toggle alone.

A mono line reading PLAY FOR SOUND also fades in beside the toggle two seconds
after the page settles, holds four, and goes. It never returns: once shown, or
once the toggle has been used, that is remembered next to the sound preference.
It is skipped entirely under reduced motion, and it is `aria-hidden`, because
the button already announces itself. There is no tap-anywhere-to-play: only the
button starts audio, because a stray click starting playback would break the
no-autoplay guarantee the suite proves.

Rules it keeps, and that
`tests/site.spec.ts` measures by counting AudioContext constructions rather
than by listening:

- **It never autoplays.** No AudioContext exists until the button is clicked.
  Not on load, not on a reload, not on an unrelated click.
- **The choice is remembered**, and honoured on the next visit by waiting for
  the reader's first gesture rather than starting on its own. `aria-pressed`
  tracks what is actually playing, not what was stored, so it never claims
  sound that is not there.
- Under `prefers-reduced-motion` the bars hold still. The audio itself still
  works if it is asked for: that setting is about motion, not sound.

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

## The camera

`components/camera-rig.tsx`. One scrubbed ScrollTrigger over the whole document
(`start: 0`, `end: 'max'`) writes a single normalised `journey.progress`, and
everything else in the scene reads from it. The camera dollies along -z between
four stations, damped rather than hard bound, so fast scrolling trails and
settles.

| Station | Section | Camera z |
| --- | --- | --- |
| 1 | Hero | the hero's own fit distance, per viewport |
| 2 | About | -7 |
| 3 | Work | -23, held for 82% of the section |
| 4 | Contact | -59 |

Station 1 holds until the point field has resolved (35% of the hero's scroll),
then the camera leaves for station 2 as the lattice delaminates: one ramp
drives both. Station 3 holds for almost all of Work, because the ring is the
thing being read and a camera moving past it would take it away. Stations 2 and 3 are the values that put a stratum exactly on the
focal plane at each of the four About beats — see `docs/decisions.md` for why
they are absolute positions rather than offsets. The pointer drift from Phase 2
is unchanged and is off under 768px.

---

## The point field

One `THREE.Points`, `components/point-field.tsx`, shaders in `shaders/`. The
same 24,000 points carry every state; nothing is ever destroyed or recreated.

- **Geometry.** `aScatter` (random in a 14 x 8 x 6 box), `aLattice` (the regular
  grid), `aStrata` (the delaminated state), `aDelay` and `aSeed` (both 0..1
  random). `position` and `aScatter` are the same buffer under two names.
- **Strata.** At station 2 the flat lattice separates into four horizontal
  layers at z -14, -18, -22 and -26, each keeping its own xy. A point's layer
  comes from its place in the grid as a 2x2 interleave, not four contiguous
  blocks, so every layer spans the full extent at double spacing and reads as a
  coherent grid rather than a quarter of one. The camera flies down between
  them.
- **Vertex.** `d` is the point's own progress, offset by `aDelay` so points do
  not arrive together, eased with a smoothstep. The two morphs chain:
  `base = mix(aScatter, aLattice, d)` then `pos = mix(base, aStrata,
  uDelaminate)`. A drift of amplitude `0.09` keeps the scatter alive before any
  scroll and falls to zero as `d` reaches 1. `gl_PointSize` divides by
  `-mvPosition.z` and multiplies by the device pixel ratio, so a point is the
  same size in CSS pixels on a 1x and a 2x screen.
- **Focus pull.** `coc = smoothstep(0, 3, abs(mvPosition.z - uFocalZ))`. An out
  of focus point is drawn larger (`* 1 + coc * 2.2`, capped at 10 CSS px so a
  point the camera passes within a unit of does not cover a quarter of the
  screen), its edge smoothstep widens so it is a soft disc rather than a large
  hard dot, and its alpha drops. Nothing gets brighter. `uFocalZ` sits on the
  lattice while it is flat and five units in front of the camera once the
  strata exist, so whatever station you are at is sharp.
- **Motion blur.** Scroll velocity, normalised and clamped, spreads the field
  along the travel axis; the focus pull turns that spread into softness. Fast
  scroll blurs, still scroll is sharp, and there is no second render pass. Off
  under 768px.
- **Pointer repulsion.** The pointer is unprojected onto the focal plane and
  pushes points aside inside a 1.6 unit radius by at most one grid cell, and
  only near the depth it is pointing at, so it disturbs one layer rather than
  all four. Off under 768px.
- **Fragment.** A round point via `smoothstep` on the distance from
  `gl_PointCoord`'s centre. Colour is `--paper`, read from this stylesheet at
  runtime rather than written into the shader. Alpha runs 0.30 scattered to
  0.75 resolved and is cut to a quarter at the far edge of the depth range.
  Normal blending, `depthWrite: false`. No additive blending, no bloom, no
  postprocessing: glow is banned, and a second bold element would be wrong.
- **Budget.** `dpr [1, 2]`, `antialias: false`, `powerPreference:
  'high-performance'`. Under 768px: 9,000 points, `dpr` capped at 1.5, and no
  drift, smear or repulsion. Delamination and the gather still happen.
  Measured at 1440 and dpr 2: scrubbing the hero through all four About beats
  is 60.1 fps mean and 16.7ms median; dragging the ring is 1.0ms of
  main-thread work at the 95th percentile, 1.3ms worst, against a 16.7ms
  budget. See `docs/blocked.md` for the refresh-rate caveat on the fps
  figures.
- **Reduced motion.** No camera travel: the camera steps between fixed station
  positions rather than travelling between them, the scene is redrawn only when
  the reader reaches a different station, and each station renders its resolved
  state. No Lenis, no scatter, no drift, no smear, and never a blank canvas.
- **Contrast.** `tests/site.spec.ts` measures every visible text element against
  a screenshot of what is actually painted behind it, with the cloud and the
  grain both active, at the hero and at two About beats. Everything clears AA
  (4.5:1, or 3:1 for large text). The cloud is not allowed to cost the type its
  contrast; if it ever does, the answer is lower alpha, never a scrim.

---

## The work ring

Four textured planes at station 3, as real meshes: `components/work-ring.tsx`.
The maths is a coverflow, driving mesh transforms rather than CSS.

- **One fractional index is the whole state.** Every card's offset folds to the
  shorter way round the ring, so four meshes serve a ring with no clones.
  `ramp = distance^0.56`; `tilt = min(44 * ramp, 82) * sign(offset)` as
  `rotation.y`; `x = offset * pitch` with `pitch = planeWidth * 1.05`;
  `z = -0.6 * planeWidth * ramp`; `opacity = max(0, 1 - 0.10 * distance)`;
  render order by distance, so the centre plane is always in front. Planes are
  6.4 x 4.27 world units, 3:2.
- **The settle is an exponential ease**, `remaining * 0.11` a frame, not a
  spring.
- **The ring lives in the top 58% of the viewport and nothing else.** The
  bottom 42% is reserved for the card copy, as real space rather than an
  overlay, so the two can never sit on top of each other. The viewing distance
  is computed per frame from two constraints, whichever is further: the centre
  plane's projected height has to fit the band with a 4vh margin, and both
  neighbours have to be inside the frame **with their tilt applied** — a tilted
  neighbour reaches further across the frame than the centre plane does, so it,
  not the centre plane, is what decides the fit. On a portrait frame the
  neighbour constraint is much the harder one: measured, the plane is 44% of
  the viewport's height at 1440 and 1024, and 22.7% at 768.
- **The ring is placed along the camera's own axes, not in world space.** The
  camera drifts toward the pointer, which at this distance is worth several
  percent of the viewport: enough to walk the plane bank down into the reserved
  text band or a neighbour off the frame edge. Solving for the placement each
  frame pins the composition whatever the camera is doing. Solved rather than
  corrected: a feedback step chases the drift, and chasing oscillates.
- **The planes are 4.8 x 3.2 world units.** Their on-screen size is set by the
  viewing distance rather than by this, so the number is free to be whatever
  keeps the whole bank inside the point shell at the distance a narrow frame
  demands.
- **Input weights.** A card takes 520px of drag, twice what it used to; a flick
  carries at most one card past where it was released; and a horizontal wheel
  gesture scrubs the ring continuously, settling to the nearest card 120ms
  after the last event. The wheel handler only claims the gesture when it is
  more sideways than vertical, so scrolling through the section is untouched.
- **The plates are the one place colour lives.** They carry about 30% of their
  original saturation, and nothing else on the site leaves the ink-paper line.
  `SRGBColorSpace` on the texture against three's sRGB output is a round trip,
  and `toneMapped` is off, so the pixels on screen are the pixels in the file:
  nothing tints, filters or corrects them. The palette test exempts exactly the
  planes' projected screen rectangle, published by the ring itself, and holds
  every pixel outside it to the line.
- **The ring only exists where it is the subject.** Its opacity is multiplied
  by the gather, so it is not in the scene 44 units behind the hero.
- **Input never happens in the canvas.** The canvas takes no pointer events, so
  the drag, the arrow keys, a focused link and the scroll all arrive from
  `components/work.tsx` and move the same index. A flick carries at most two
  cards, and one deliberate swipe or drag moves exactly one. While a keyboard
  reader is inside the list, the list drives the ring:
  a scroll still settling underneath them cannot take away the card they just
  focused.
- **The card copy is a reserved band, not an overlay.** It sticks at the band's
  own edge, and all four projects are rendered stacked in one grid cell with
  only the centred one opaque. The band is therefore always as tall as the
  longest copy and nothing reflows as the ring turns. Order: project name in
  the display face, the mono metadata row, the body, the figures, the link.
  `tests/site.spec.ts` asserts the ring's projected footprint and the band's
  box do not intersect, at 1440, 1024 and 768, at rest and mid-rotation.
- **The focus racks onto whatever is centred.** `uFocalZ` tracks the centre
  plane's world z, so its neighbours fall off through the coc maths the point
  field already uses.

### The shell

At station 3 the point field gathers into `aRing`, a tunnel of points down the
camera's axis at radius 5.6, spanning 20 units of z. Every point carries a
radial jitter of up to 20% of that radius, and its angle and depth are jittered
too: an exactly even shell reads as a printed halftone, which is a regular dot
grid, which this design avoids on purpose. The depth fade opens with the gather
as well, from a six unit window to a twenty-two unit one, so the tunnel grades
away instead of sitting at one flat alpha behind the planes. The radius is outside the
centre plane's bounds by construction — the plane's half diagonal is 3.85 — so
the shell can never cross the face the reader is looking at, and the vertex
shader drops a point's alpha outright if it ever finds itself in front of the
centred plane's silhouette. The tunnel is baked against the inverse of the
point object's own tilt, so it lands square in world space while the lattice
keeps its angle.

### The letterbox

Two bars of `--ink`, scrubbed from 0 to 6vh as the section arrives and back to
0 as it leaves. An aspect ratio change, not a decoration: no border, no
gradient, and below the rail so the rail is never covered.

### Under 768px, and under reduced motion

No ring, and no meshes loaded at all. The four projects stack vertically as
plain images with their copy below. A draggable 3D ring on a phone fights the
browser's own gestures, and simpler is correct there.

### The semantic layer

The meshes are visual only. `components/work-list.tsx` is a real `<ul>` of four
`<li>`, each with a heading, the metadata, the description and a real `<a>` to
the live URL — Orinto is not shipped, so it carries a status rather than a
link. On desktop the list is clipped to a pixel; it is never `display: none`
and never `visibility: hidden`, because the accessibility tree is the one thing
it exists for. A link taking focus un-clips it and brings the link on screen,
the same move the skip link makes. An `aria-live="polite"` region announces the
centred project as the ring moves.

---

## Grain

`components/grain.tsx`. A 128x128 monochrome noise tile, regenerated at roughly
12fps and repeated across a fixed full-viewport canvas at z-index 60, inert to
the pointer. `mix-blend-mode: overlay` at `opacity: 0.055`.

Every pixel is equal across r, g and b, so it moves luminance and never hue:
the two-colour rule survives it, which the palette test checks by sampling the
rendered page rather than the stylesheet. Under reduced motion it paints one
static frame. The interval is cleared on unmount.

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

## Phase 5 — the inversion

The site is `--ink` ground and `--paper` type from the first pixel to the last
section, and then it turns over. Contact is the only inverted ground on the
site, which is what makes it an ending rather than another section.

It is not a new colour. `--inversion` runs 0 to 1 across the first 40% of the
contact section and every value derived from it is a mix of the same two
tokens, so the palette is unchanged: `--chrome` for the fixed rail and toggle,
`--ink-quiet` / `--ink-faint` / `--ink-rule` for the type on the turned ground,
each one the exact counterpart of the `--paper-*` set used everywhere above it.

The point field arrives at `--paper` on the same curve as the ground, so the
canvas and the page reach the same value together and there is no seam between
them. The scatter that opened the site closes it as one plane.

The type is `--ink` throughout and arrives after the ground rather than
crossing with it. See `docs/decisions.md`: a two-colour cross-fade of ground
and type has to pass through the value where they are the same colour, and
there is no way to keep it readable through that point.
