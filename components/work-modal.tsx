"use client";

/**
 * Project detail modal.
 *
 * Two entry points: the floating ring CTA on desktop (work.tsx), and the
 * "Full report" control under the mobile carousel (work-mobile.tsx). Without
 * the second, role/problem/built/stack render nowhere on a phone.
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

        {/* Title */}
        <h2 className="wm-title">{project.name}</h2>

        {/* Structured brief */}
        <dl className="wm-brief">
          <div className="wm-row">
            <dt>ROLE</dt>
            <dd>{project.role}</dd>
          </div>
          <div className="wm-row">
            <dt>PROBLEM</dt>
            <dd>{project.problem}</dd>
          </div>
          <div className="wm-row">
            <dt>BUILT</dt>
            <dd>{project.built}</dd>
          </div>
          <div className="wm-row">
            <dt>STACK</dt>
            <dd className="wm-stack">
              {project.stack.map((t) => (
                <span key={t} className="wm-tag">{t}</span>
              ))}
            </dd>
          </div>
          {project.figures ? (
            <div className="wm-row">
              <dt>IMPACT</dt>
              <dd>{project.figures}</dd>
            </div>
          ) : null}
        </dl>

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
