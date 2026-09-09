"use client";

/**
 * Mobile work — stacked fan carousel with card-flip detail view.
 * Drag left/right to browse. Tap "Details" to flip the active card.
 * aria-hidden because WorkList (work-semantics) is always in the DOM.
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

const TOTAL = PROJECTS.length;
type Project = (typeof PROJECTS)[0];

// ── Per-card component (hooks must live in a component, not a map callback) ──

interface CardProps {
  project: Project;
  index: number;
  progress: MotionValue<number>;
  isCurrent: boolean;
  isFlipped: boolean;
}

function WorkCard({ project, index, isCurrent, isFlipped, progress }: CardProps) {
  const offset  = useTransform(progress, (p) => index - p);
  const x       = useTransform(offset, (o) => o * 70);
  const rotate  = useTransform(offset, (o) => o * 7);
  const y       = useTransform(offset, (o) => Math.abs(o) * 14 + Math.abs(o) * Math.abs(o) * 3);
  const scale   = useTransform(offset, (o) => Math.max(0.62, 1 - Math.abs(o) * 0.1));
  const opacity = useTransform(offset, (o) => Math.max(0.18, 1 - Math.abs(o) * 0.38));
  const zIndex  = useTransform(offset, (o) => Math.round(20 - Math.abs(o) * 4));

  return (
    <motion.div
      className="wmc-card-wrap"
      style={{ x, rotate, y, scale, opacity, zIndex }}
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
              style={{ objectFit: "cover", objectPosition: "center" }}
              priority={index === 0}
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

        {/* ── BACK ── */}
        <div className="wmc-card-face wmc-card-back">
          <div className="wmc-card-body wmc-card-back-body">
            <h3 className="wmc-card-name">{project.name}</h3>
            <p className="wmc-card-desc">{project.description}</p>
            {project.href ? (
              <a
                className="wmc-card-link"
                href={project.href}
                target="_blank"
                rel="noreferrer"
              >
                {project.linkLabel}&nbsp;↗
              </a>
            ) : (
              <span className="wmc-card-status">{project.linkLabel}</span>
            )}
          </div>
        </div>

      </div>
    </motion.div>
  );
}

// ── Main component ──

export default function WorkMobile() {
  const progress   = useMotionValue(0);
  const [current,  setCurrent]  = useState(0);
  const [flipped,  setFlipped]  = useState(false);
  const dragOrigin = useRef(0);

  useMotionValueEvent(progress, "change", (v) => {
    const idx = Math.max(0, Math.min(TOTAL - 1, Math.round(v)));
    if (idx !== current) {
      setCurrent(idx);
      setFlipped(false);
    }
  });

  const onDragStart = useCallback(() => {
    dragOrigin.current = progress.get();
  }, [progress]);

  const onDrag = useCallback(
    (_: PointerEvent | MouseEvent | TouchEvent, info: PanInfo) => {
      const next = dragOrigin.current - info.offset.x / 260;
      progress.set(Math.max(0, Math.min(TOTAL - 1, next)));
    },
    [progress],
  );

  const onDragEnd = useCallback(
    (_: PointerEvent | MouseEvent | TouchEvent, info: PanInfo) => {
      const raw = progress.get();
      const vel = info.velocity.x;
      let target = Math.round(raw);
      if (vel >  300) target = Math.max(0,        Math.floor(raw));
      if (vel < -300) target = Math.min(TOTAL - 1, Math.ceil(raw));
      animate(progress, target, { type: "spring", stiffness: 280, damping: 34 });
    },
    [progress],
  );

  const goTo = useCallback(
    (idx: number) => {
      setFlipped(false);
      animate(progress, idx, { type: "spring", stiffness: 280, damping: 34 });
    },
    [progress],
  );

  return (
    <div className="wmc-root" aria-hidden="true">

      {/* Header */}
      <div className="wmc-header">
        <span className="wmc-label">Selected Work</span>
        <span className="wmc-count">
          {String(current + 1).padStart(2, "0")}&thinsp;/&thinsp;{String(TOTAL).padStart(2, "0")}
        </span>
      </div>

      {/* Stacked fan stage */}
      <div className="wmc-stage">
        {/* Drag surface — sits above cards so touch is captured reliably */}
        <motion.div
          className="wmc-drag"
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.04}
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
            isCurrent={index === current}
            isFlipped={index === current && flipped}
          />
        ))}
      </div>

      {/* Flip control — outside stage so it clears the drag surface */}
      <div className="wmc-controls">
        <button
          className={`wmc-flip-btn${flipped ? " wmc-flip-btn--flipped" : ""}`}
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? "Back to image" : "Show project details"}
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
          <span>{flipped ? "Back" : "Details"}</span>
        </button>
      </div>

      {/* Dot navigation */}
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
  );
}
