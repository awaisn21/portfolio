# Design plan

Source of truth for every colour, type, spacing and motion value in this site.
Derived from the design brief in `docs/content.md`. Nothing here may be
overridden in a component — tokens land in `app/globals.css` in T2 and
components consume them by name.

Brief, restated in one line: **an art piece you are welcomed into — a dark
room, one warm light, and a scroll that moves in three dimensions.**

---

## Palette

Six values. The room is monochrome; the only chroma in the site is *light*.

| Token | Hex | Role |
| --- | --- | --- |
| `--ink` | `#0B0B0F` | Page base. Near-black with a faint violet cast so it reads as a room, not as `#000`. |
| `--slate` | `#15161C` | Raised surfaces: work plates, the contact block, anything sitting above the base. |
| `--hairline` | `#272A33` | Borders and rules. Used at 1px, never as a fill. |
| `--chalk` | `#F2F1ED` | Primary text. Warm off-white — pure `#FFFFFF` on `--ink` glares at full-bleed sizes. |
| `--ash` | `#8B8D99` | Secondary text, metadata, inactive states. 5.9:1 on `--ink`. |
| `--sodium` | `#FFB765` | **Key light.** The signature glow, link underlines, focus ring, the one hovered plate. 11.4:1 on `--ink`. |
| `--cobalt` | `#4C6FFF` | **Rim light.** Far-side depth cue on 3D geometry only. Never text, never a fill, never a border. |

Rules for use:
- `--sodium` and `--cobalt` are a *lighting pair*, not a brand palette. They exist
  to give the signature element physical depth: warm light in front, cool light
  behind. Outside the signature, `--sodium` appears only on focus rings, link
  underlines, and one hovered element at a time.
- No gradients other than the light falloff inside the signature element.
- Contrast floor: any text pairing must clear 4.5:1 against its own background.
  `--ash` on `--slate` is 5.4:1 and is the lowest pairing permitted.

Radius: `--radius: 14px` base (`sm` 8px, `lg` 20px, `full` 999px). Soft, not
squared — see the constraint check below.

---

## Type

**Display — Bricolage Grotesque** (variable, `next/font/google`). A grotesque with
slightly irregular terminals and a real width axis. Carries "precise and playful"
without a novelty face. Used for the name, section headings, and project titles.
Weights 400–700, optical sizing on, `letter-spacing: -0.03em` at display sizes.

**Body — Geist Sans** (`next/font/google`). Deliberately quiet. The display face
and the signature element carry the personality; body copy should read as though
nobody designed it.

**Metadata — Geist Mono.** For stacks, roles and outcomes only — the content in
`docs/content.md` is dense with framework names and numbers, and a mono face
makes them scannable instead of decorative. Uppercase, `letter-spacing: 0.12em`.

### Scale

Fluid, clamped between the 375px and 1440px breakpoints. Line-height falls as
size rises.

| Token | Size | Line height | Face |
| --- | --- | --- | --- |
| `--text-display` | `clamp(3.25rem, 11vw, 8.5rem)` | 0.92 | Display |
| `--text-h2` | `clamp(2rem, 5.5vw, 4rem)` | 1.0 | Display |
| `--text-h3` | `clamp(1.375rem, 2.4vw, 2rem)` | 1.15 | Display |
| `--text-lead` | `clamp(1.0625rem, 1.6vw, 1.25rem)` | 1.5 | Body |
| `--text-body` | `1rem` | 1.6 | Body |
| `--text-small` | `0.875rem` | 1.5 | Body |
| `--text-meta` | `0.75rem` | 1.4 | Mono |

Measure is capped at `--measure: 62ch` for body copy, `34ch` for the hero
positioning line.

### Spacing

4px base, named so components never write a raw number.

`--space-3xs 4` · `--space-2xs 8` · `--space-xs 12` · `--space-sm 16` ·
`--space-md 24` · `--space-lg 40` · `--space-xl 64` · `--space-2xl 96` ·
`--space-3xl 144` · `--space-4xl 208` (px)

Section rhythm: `--space-3xl` between sections on desktop, `--space-2xl` below
768px. Gutter: `--space-md` on mobile, `--space-xl` from 1024px. Content column
maxes at `--width-content: 1120px`.

---

## Layout

One page, one column, read top to bottom, with the 3D signature occupying the
first screen and a half. The hero is a full-viewport dark stage: the name set in
display type sits centred behind the aperture (below), the one-line description
from `docs/content.md` sits under it at `--text-lead`, and a single primary
action — an email link — sits under that; nothing else competes. Scrolling past
the hero opens the aperture and hands the page over to **Selected work**, which
is a stack of four full-width plates rather than a grid of cards: each plate is
a `--slate` panel holding the project name at `--text-h3`, the one-line
description, and a mono row of role / stack / outcome, with the link as the
plate's only interactive target. Plates are typographic, not image-led —
`docs/content.md` supplies no project imagery, so the design must not depend on
it. **About** follows as a single measured column of body copy over the bare
`--ink` base — the quietest moment on the page, deliberately, after the work.
**Contact** closes as one `--slate` block: the email as a real `mailto:` set at
`--text-h3`, then GitHub, LinkedIn and X as a mono row. The footer is one
hairline and one line of mono text. No sticky header, no nav, no scroll
progress bar — the aperture already tells you where you are.

Numbered markers (01/02/03) are **not** used. The four projects are a set, not a
sequence, and numbering them would imply a ranking `docs/content.md` does not
give.

---

## Signature

**The aperture.** The hero is closed when you land: a shallow 3D array of ~18
thin vertical slats spanning the viewport, edge-on and nearly shut, rendered in
`@react-three/fiber`. A single warm `--sodium` key light sits behind them, so at
rest all you see is thin bars of light between near-black blades, with a faint
`--cobalt` rim catching their far edges. As you scroll the first viewport, the
slats rotate open in a staggered sweep from the centre outward, the warm light
floods forward, and the name and positioning line are revealed standing behind
them. The slats do not disappear — they settle to a fully open, edge-on position
and become the vertical rails the work plates slide along further down the page.

Why this and not something else: the brief asks for a site that "feels like it's
welcoming you in" and for scroll-driven 3D rather than a static scroll. An
opening door is literally that, it gives the scroll a job beyond translating
content upward, and it explains the palette — the site is monochrome because the
only colour in the room is the light coming through.

This is the one bold element. Everything else on the page — plates, about,
contact, footer — stays flat, quiet and typographic. If a second piece of
decoration starts competing with the aperture, the second piece is wrong.

Constraints on the implementation (for T5):
- Under `prefers-reduced-motion`, the aperture renders **already open and
  static**: no rotation, no scroll binding, no `useFrame` loop. The hero must be
  fully legible in that state.
- The scroll binding drives rotation only. It never hijacks scroll position,
  never pins, and never changes document height beyond the hero's own two
  viewports.
- Below 768px the slat count drops to ~10 and the geometry flattens; the effect
  must never cause horizontal overflow at 375px.
- If WebGL is unavailable, the hero falls back to the open, static composition.
  A missing canvas must not produce a console error.

---

## Motion

Values live as named variants in `lib/motion.ts` (T4). Components import them;
no component writes an inline transition object.

| Token | Value | Used for |
| --- | --- | --- |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Entrances, reveals, the aperture sweep |
| `--ease-inout` | `cubic-bezier(0.65, 0, 0.35, 1)` | State changes that reverse (hover in/out) |
| `--dur-micro` | `180ms` | Hover, focus, underline |
| `--dur-element` | `420ms` | A single plate or line arriving |
| `--dur-section` | `720ms` | A section reveal, the aperture opening |

- Scroll progress is smoothed with a spring (`stiffness 120, damping 30, mass 0.4`)
  so the aperture never snaps on a trackpad flick.
- Scroll reveals use `whileInView` with `viewport={{ once: true, amount: 0.35 }}`
  — they fire once and do not replay on scroll-up.
- Stagger between siblings: `0.06s`, capped at six children.
- Every variant has a reduced-motion twin that resolves to opacity 1, no
  transform, duration 0.

---

## Constraint check

Checked against the three banned defaults in `CLAUDE.md`, and revised where it
failed.

- **(a) Cream + high-contrast serif + terracotta** — not applicable. Dark base,
  no serif anywhere in the plan.
- **(b) Near-black + one acid-green or vermilion accent** — the first draft
  failed this: `#0B0B0F` with a single amber accent is the same shape of idea.
  Revised twice. The base is no longer neutral near-black but carries a violet
  cast, the text is warm `--chalk` rather than white, and the chroma is a
  two-source *lighting* system (`--sodium` key, `--cobalt` rim) that exists to
  make the signature geometry read as physical — not a single accent stamped on
  buttons and headings. Neither accent is acid-green or vermilion.
- **(c) Broadsheet, hairline rules, zero radius** — the first draft used 0px
  radius and rules between every section. Revised: radius base is 14px, and
  hairlines are limited to two on the whole page (above the contact block, above
  the footer). Section separation is done with space, not lines.

Also checked: boldness is spent in exactly one place (the aperture); numbered
markers are absent because the content is not a sequence.

---

## Notes for later tasks

- `components/portfolio-gallery.tsx` and its Unsplash placeholder projects are
  scaffolding from before this plan. T5/T6 replace them; nothing in this
  document should be read as endorsing them.
- `app/globals.css` currently ships the default shadcn light/dark token set.
  T2 replaces those values with the tokens above. The site has no light theme —
  `docs/PRD.md` puts a theme toggle out of scope for v1, and the brief specifies
  a dark base.
- Project imagery and two project links are missing from `docs/content.md`; see
  `docs/blocked.md`. The layout above is designed to be complete without them.
