"use client";

/**
 * Mobile work — stacked fan carousel with card-flip detail view.
 *
 * Drag left/right to browse; tap "Details" to flip the active card.
 * aria-hidden because WorkList (work-semantics) is always in the DOM as the
 * accessible layer.
 *
 * Performance note: z-index is a plain number derived from `current`, never a
 * MotionValue. Animating it re-stacks every card on every frame, which is what
 * made the fan stutter under a drag.
 */

import { memo, useCallback, useRef, useState } from "react";
import {
  useMotionValue,
  useTransform,
  useMotionValueEvent,
  animate,
  motion,
  type MotionValue,
} from "motion/react";
import Image from "next/image";
import { PROJECTS, planeSrc } from "@/components/work-list";
import WorkModal from "@/components/work-modal";
import { ringStore } from "@/components/work-ring";

const TOTAL = PROJECTS.length;
const LAST = TOTAL - 1;

/**
 * Pixels of drag that advance the fan by one card.
 *
 * This is most of what "the card settles with a lag" actually is. At 190 a
 * typical 90px thumb swipe moved the fan under half a card, so the spring was
 * left to cover the larger half on its own — the finger let go early and the
 * card drifted the rest of the way by itself. At 140 the same swipe covers
 * about two thirds and the fan reads as following the thumb rather than
 * catching up to it.
 */
const DRAG_SPAN = 140;
/** Fraction of a card that commits to the next one on release. */
const COMMIT = 0.2;
/** Velocity, px/s, that counts as a flick regardless of distance. */
const FLICK = 260;
/**
 * How far past the committed card the fan must travel before the next one
 * takes over. Rounding at the midpoint is what made the fan flicker: a resting
 * finger jitters a pixel either way, the rounded index flips back and forth,
 * and every flip restacks all four cards and fires the audio mark again.
 */
const COMMIT_BAND = 0.6;
/** A finger still for this long before lifting has stopped, whatever it was doing. */
const REST_MS = 90;
/** Resistance past the first and last card. */
const EDGE_PULL = 0.32;
/**
 * The settle. Damping ratio 0.86 rather than the 1.05 this was: over 1 the
 * spring is overdamped and approaches its target asymptotically, which is
 * precisely what reads as lag — it creeps the last few percent instead of
 * arriving. Just under 1 it lands, with an overshoot too small to see as a
 * bounce, and the natural frequency is up from 13.7 to 19.4 rad/s besides.
 */
const SETTLE = { type: "spring", stiffness: 340, damping: 30, mass: 0.9 } as const;

type Project = (typeof PROJECTS)[0];

/* -------------------------------------------------------------------------- */

interface CardProps {
  project: Project;
  index: number;
  progress: MotionValue<number>;
  isCurrent: boolean;
  isFlipped: boolean;
  depth: number;
}

const WorkCard = memo(function WorkCard({
  project,
  index,
  isCurrent,
  isFlipped,
  depth,
  progress,
}: CardProps) {
  const offset  = useTransform(progress, (p) => index - p);
  const x       = useTransform(offset, (o) => o * 66);
  const rotate  = useTransform(offset, (o) => o * 5);
  const y       = useTransform(offset, (o) => Math.abs(o) * 10 + o * o * 2.5);
  const scale   = useTransform(offset, (o) => Math.max(0.68, 1 - Math.abs(o) * 0.085));
  const opacity = useTransform(offset, (o) => Math.max(0.22, 1 - Math.abs(o) * 0.33));

  return (
    <motion.div
      className="wmc-card-wrap"
      style={{ x, rotate, y, scale, opacity, zIndex: depth }}
      aria-hidden={!isCurrent}
    >
      <div className={`wmc-card${isCurrent && isFlipped ? " wmc-card--flipped" : ""}`}>

        {/* ── FRONT ── */}
        <div className="wmc-card-face wmc-card-front">
          <div className="wmc-card-img">
            <Image
              src={planeSrc(project.slug)}
              alt=""
              fill
              sizes="78vw"
              quality={72}
              style={{ objectFit: "cover", objectPosition: "center" }}
              priority={index < 2}
            />
            <span className="wmc-card-num">{String(index + 1).padStart(2, "0")}</span>
          </div>
          <div className="wmc-card-body">
            <h3 className="wmc-card-name">{project.name}</h3>
            <p className="wmc-card-meta">{project.meta}</p>
            {project.figures && (
              <p className="wmc-card-figures">{project.figures}</p>
            )}
          </div>
        </div>

        {/* ── BACK ──
            Copy only. Anything tappable belongs in the controls row below the
            stage: the drag surface covers the cards, so a control on a card
            face never receives the tap. */}
        <div className="wmc-card-face wmc-card-back">
          <div className="wmc-card-body wmc-card-back-body">
            <h3 className="wmc-card-name">{project.name}</h3>
            <p className="wmc-card-desc">{project.description}</p>
          </div>
        </div>

      </div>
    </motion.div>
  );
});

/* -------------------------------------------------------------------------- */

export default function WorkMobile() {
  const progress = useMotionValue(0);
  const [current, setCurrent] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [report, setReport] = useState(false);

  // Drag state lives in refs: none of it should cost a render.
  /** The pointer that owns the gesture; a second finger is ignored outright. */
  const pointer = useRef<number | null>(null);
  const startX = useRef(0);
  const origin = useRef(0);
  /** The settled card the gesture began from. One swipe never leaves ±1 of it. */
  const base = useRef(0);
  const lastX = useRef(0);
  const lastT = useRef(0);
  const velocity = useRef(0);
  /** The settle in flight, so a new gesture can take the value back from it. */
  const settle = useRef<ReturnType<typeof animate> | null>(null);
  /** The committed card, readable from a handler without re-subscribing it. */
  const committed = useRef(0);

  const stopSettle = useCallback(() => {
    settle.current?.stop();
    settle.current = null;
  }, []);

  // Hysteresis rather than Math.round: the card commits only once the fan is
  // clearly past it, and then stays committed. See COMMIT_BAND.
  useMotionValueEvent(progress, "change", (v) => {
    const from = committed.current;
    if (Math.abs(v - from) < COMMIT_BAND) return;
    const idx = Math.max(0, Math.min(LAST, Math.round(v)));
    if (idx === from) return;
    committed.current = idx;
    setCurrent(idx);
    setFlipped(false);
    setReport(false);
    // The mark the desktop ring plays when it settles on a new card.
    // sound-toggle subscribes to ringStore, but the store only announces from
    // advance() — the ring's per-frame loop — and the ring is not rendered
    // under 768px. dragTo sets the position outright and announces once.
    ringStore.dragTo(idx);
  });

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (pointer.current !== null || !e.isPrimary) return;
      // Take the value back from a settle still in flight. Without this the
      // spring and the finger both write progress on the same frames, which is
      // the judder you get grabbing the fan straight after a hard swipe.
      stopSettle();
      pointer.current = e.pointerId;
      startX.current = e.clientX;
      origin.current = progress.get();
      // Rounded, so grabbing the fan mid-flight still anchors the gesture to a
      // real card rather than to wherever the animation happened to be.
      base.current = Math.max(0, Math.min(LAST, Math.round(progress.get())));
      lastX.current = e.clientX;
      lastT.current = performance.now();
      velocity.current = 0;
      // Capture, so a finger that leaves the surface mid-swipe still reports.
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [progress, stopSettle],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== pointer.current) return;
      let next = origin.current - (e.clientX - startX.current) / DRAG_SPAN;

      // One card per gesture. Past a single card the fan resists instead of
      // running on, so a hard swipe arrives at the neighbour rather than
      // skidding two or three along and settling somewhere unintended.
      const lo = base.current - 1;
      const hi = base.current + 1;
      if (next < lo) next = lo + (next - lo) * EDGE_PULL;
      else if (next > hi) next = hi + (next - hi) * EDGE_PULL;

      // The same resistance again at the ends of the list.
      if (next < 0) next *= EDGE_PULL;
      else if (next > LAST) next = LAST + (next - LAST) * EDGE_PULL;

      progress.set(next);

      // Velocity, smoothed. A raw per-event delta over one or two milliseconds
      // is mostly noise, and the flick threshold reads it directly.
      const now = performance.now();
      const dt = now - lastT.current;
      if (dt > 0) {
        const v = ((e.clientX - lastX.current) / dt) * 1000;
        velocity.current = velocity.current * 0.4 + v * 0.6;
        lastX.current = e.clientX;
        lastT.current = now;
      }
    },
    [progress],
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== pointer.current) return;
      pointer.current = null;
      const raw = progress.get();
      // Travelled distance, in cards. Positive is forward (finger left),
      // negative is back (finger right).
      const moved = raw - origin.current;
      // A finger that came to rest before lifting is not a flick, however fast
      // it was moving beforehand. No pointermove fires while it is held still,
      // so velocity kept the value it had at the start of the gesture and a
      // hard-swipe-then-hold released as though it were still travelling.
      // Finger right is positive velocity, which means going back.
      const idle = performance.now() - lastT.current;
      const vel = idle > REST_MS ? 0 : velocity.current;

      // Distance decides first, velocity only sharpens it. Math.round alone
      // needs more than half a card of travel before it commits, which made a
      // slow, deliberate swipe snap back — and a swipe off the last card is
      // exactly the deliberate kind. Both directions run this same path.
      let target: number;
      if (vel <= -FLICK) target = Math.ceil(raw);
      else if (vel >= FLICK) target = Math.floor(raw);
      else if (Math.abs(moved) >= COMMIT)
        target = moved > 0 ? Math.ceil(raw) : Math.floor(raw);
      else target = Math.round(raw);

      // A flick can round past the window the drag was held inside, so the
      // one-card rule is enforced here too, not only while dragging.
      target = Math.max(base.current - 1, Math.min(base.current + 1, target));
      target = Math.max(0, Math.min(LAST, target));
      settle.current = animate(progress, target, SETTLE);
    },
    [progress],
  );

  const goTo = useCallback(
    (idx: number) => {
      stopSettle();
      setFlipped(false);
      settle.current = animate(progress, idx, SETTLE);
    },
    [progress, stopSettle],
  );

  const active = PROJECTS[current];

  return (
    <>
    {/* The carousel is aria-hidden: WorkList (work-semantics) is the
        accessible layer. The modal must therefore sit outside it — a dialog
        inside an aria-hidden subtree is invisible to a screen reader. */}
    <div className="wmc-root" aria-hidden="true">

      <div className="wmc-header">
        <span className="wmc-label">Selected Work</span>
        <span className="wmc-count">
          {String(current + 1).padStart(2, "0")}&thinsp;/&thinsp;{String(TOTAL).padStart(2, "0")}
        </span>
      </div>

      <div className="wmc-stage">
        {/* Drag surface. Plain pointer events rather than Framer's drag: the
            surface is pinned anyway (it never moves), so all the drag
            machinery bought here was a layout projection measured on every
            touch-down, which is exactly where a swipe felt like it caught.
            Reading clientX directly is a subtraction per move. */}
        <div
          className="wmc-drag"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        {PROJECTS.map((project, index) => (
          <WorkCard
            key={project.slug}
            project={project}
            index={index}
            progress={progress}
            depth={TOTAL - Math.abs(index - current)}
            isCurrent={index === current}
            isFlipped={index === current && flipped}
          />
        ))}
      </div>

      {/* Outside the stage so these clear the drag surface. Two actions per
          face: the front reaches the live site without a tap spent getting
          there, the back reaches the full report. */}
      <div className="wmc-controls">
        <button
          className={`wmc-flip-btn${flipped ? " wmc-flip-btn--flipped" : ""}`}
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? "Back to image" : "Show project overview"}
        >
          <svg
            width="12" height="12" viewBox="0 0 24 24"
            fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
            aria-hidden="true"
          >
            {flipped ? (
              <polyline points="15 18 9 12 15 6" />
            ) : (
              <>
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" strokeWidth="2.5" />
              </>
            )}
          </svg>
          <span>{flipped ? "Back" : "Overview"}</span>
        </button>

        {flipped ? (
          <button
            className="wmc-flip-btn"
            onClick={() => setReport(true)}
            aria-label={`Full report for ${active.name}`}
          >
            <span>Full report</span>
            <span aria-hidden="true">→</span>
          </button>
        ) : active.href ? (
          <a
            className="wmc-flip-btn"
            href={active.href}
            target="_blank"
            rel="noreferrer"
          >
            <span>{active.linkLabel}</span>
            <span aria-hidden="true">↗</span>
          </a>
        ) : (
          <span className="wmc-flip-btn wmc-flip-btn--static">
            {active.linkLabel}
          </span>
        )}
      </div>

      <div className="wmc-dots">
        {PROJECTS.map((p, i) => (
          <button
            key={p.slug}
            className={`wmc-dot${i === current ? " wmc-dot--active" : ""}`}
            onClick={() => goTo(i)}
            aria-label={`Go to ${p.name}`}
          />
        ))}
      </div>

    </div>

    {report ? (
      <WorkModal project={active} onClose={() => setReport(false)} />
    ) : null}
    </>
  );
}
