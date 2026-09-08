"use client";

/**
 * Project detail modal — opens from the floating CTA in work.tsx.
 *
 * Full-viewport overlay, dark, no chrome. Press Escape or click the backdrop
 * to close. Body scroll is locked while open.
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

        {/* Header */}
        <p className="wm-eyebrow">{project.meta}</p>
        <h2 className="wm-title">{project.name}</h2>

        {/* Body */}
        <p className="wm-description">{project.description}</p>

        {project.figures ? (
          <p className="wm-figures">{project.figures}</p>
        ) : null}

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
