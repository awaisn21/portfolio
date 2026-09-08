"use client";

/**
 * Project detail modal — opens from the floating CTA in work.tsx.
 *
 * Deliberately does not repeat the card copy. The card shows the one-liner
 * and the figures. The modal goes one layer deeper: the how, the decisions,
 * what was hard, and a handful of facts worth clicking for.
 */

import { useEffect } from "react";
import type { Project } from "@/components/work-list";

interface WorkModalProps {
  project: Project;
  onClose: () => void;
}

export default function WorkModal({ project, onClose }: WorkModalProps) {
  // Lock body scroll while the modal is open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    /* Backdrop */
    <div
      className="wm-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={project.name}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="wm-panel">
        {/* Close */}
        <button className="wm-close" onClick={onClose} aria-label="Close">
          ✕
        </button>

        {/* Title only — meta is already on the card */}
        <h2 className="wm-title">{project.name}</h2>

        {/* Deeper paragraph: how it was built, what was hard */}
        <p className="wm-detail">{project.detail}</p>

        {/* Short highlights — facts that didn't fit the card */}
        <ul className="wm-highlights">
          {project.highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>

        {/* Footer CTA */}
        <div className="wm-footer">
          {project.href ? (
            <a
              className="wm-link"
              href={project.href}
              target="_blank"
              rel="noreferrer"
            >
              {project.linkLabel} ↗
            </a>
          ) : (
            <span className="wm-status">{project.linkLabel}</span>
          )}
        </div>
      </div>
    </div>
  );
}
