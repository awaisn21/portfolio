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

import { useCallback, useRef, useState } from "react";
import {
  useMotionValue,
  useTransform,
  useMotionValueEvent,
  animate,
  motion,
  type PanInfo,
  type MotionValue,
} from "motion/react";
import Image from "next/image";
import { PROJECTS, planeSrc } from "@/components/work-list";
import WorkModal from "@/components/work-modal";
import { ringStore } from "@/components/work-ring";

const TOTAL = PROJECTS.length;
const LAST = TOTAL - 1;

/** Pixels of drag that advance the fan by one card. */
const DRAG_SPAN = 190;
/** Fraction of a card that commits to the next one on release. */
const COMMIT = 0.2;
/** Velocity, px/s, that counts as a flick regardless of distance. */
const FLICK = 260;
/** Resistance past the first and last card. */
const EDGE_PULL = 0.32;
/** Soft settle — low stiffness, high damping, no visible bounce. */
const SETTLE = { type: "spring", stiffness: 170, damping: 26, mass: 0.9 } as const;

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

function WorkCard({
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
}

/* -------------------------------------------------------------------------- */

export default function WorkMobile() {
  const progress = useMotionValue(0);
  const [current, setCurrent] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [report, setReport] = useState(false);
  const origin = useRef(0);

  // Only fires when the settled card actually changes, not every frame.
  useMotionValueEvent(progress, "change", (v) => {
    const idx = Math.max(0, Math.min(LAST, Math.round(v)));
    if (idx !== current) {
      setCurrent(idx);
      setFlipped(false);
      setReport(false);
      // The mark that plays when the desktop ring settles on a new card.
      // sound-toggle subscribes to ringStore and ticks on every announcement,
      // but the store only announces from advance(), which is the ring's own
      // per-frame loop — and the ring is not rendered under 768px. So nothing
      // ever moved the store here and the carousel was silent. dragTo sets the
      // position outright and announces, which is the whole of what this
      // carousel needs from the store: no ring is listening on mobile, and
      // announce() still fires once per card, never per frame.
      ringStore.dragTo(idx);
    }
  });

  const onDragStart = useCallback(() => {
    origin.current = progress.get();
  }, [progress]);

  const onDrag = useCallback(
    (_: PointerEvent | MouseEvent | TouchEvent, info: PanInfo) => {
      let next = origin.current - info.offset.x / DRAG_SPAN;
      // Rubber-band rather than a hard stop at either end.
      if (next < 0) next *= EDGE_PULL;
      else if (next > LAST) next = LAST + (next - LAST) * EDGE_PULL;
      progress.set(next);
    },
    [progress],
  );

  const onDragEnd = useCallback(
    (_: PointerEvent | MouseEvent | TouchEvent, info: PanInfo) => {
      const raw = progress.get();
      // Travelled distance, in cards. Positive is forward (finger left),
      // negative is back (finger right).
      const moved = raw - origin.current;
      // Finger right is positive velocity, which means going back.
      const vel = info.velocity.x;

      // Distance decides first, velocity only sharpens it. The drag surface is
      // pinned (zero-size constraints, no elastic) so the element itself never
      // moves, and the velocity reported for it understates the gesture —
      // leaning on velocity made a deliberate, slow swipe fall back to
      // Math.round, which needs more than half a card of travel to commit.
      // That asymmetry is why swiping back felt worse than swiping forward.
      let target: number;
      if (vel <= -FLICK) target = Math.ceil(raw);
      else if (vel >= FLICK) target = Math.floor(raw);
      else if (Math.abs(moved) >= COMMIT)
        target = moved > 0 ? Math.ceil(raw) : Math.floor(raw);
      else target = Math.round(raw);

      animate(progress, Math.max(0, Math.min(LAST, target)), SETTLE);
    },
    [progress],
  );

  const goTo = useCallback(
    (idx: number) => {
      setFlipped(false);
      animate(progress, idx, SETTLE);
    },
    [progress],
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
        {/* Drag surface. Elastic 0 so the surface itself never transforms —
            one less animated element per frame. */}
        <motion.div
          className="wmc-drag"
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0}
          dragMomentum={false}
          onDragStart={onDragStart}
          onDrag={onDrag}
          onDragEnd={onDragEnd}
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
