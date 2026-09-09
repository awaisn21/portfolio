"use client";

/**
 * Mobile work carousel — replaces the stacked list on compact viewports.
 *
 * Each project occupies one full viewport. CSS scroll-snap handles navigation:
 * no JS gesture code, no competing with the browser's own scroll. The plane
 * images fill the background; a gradient pulls the text up from the bottom.
 *
 * This component is aria-hidden because WorkList (stacked={false}) is always
 * in the DOM as the accessible semantic layer. This file is purely visual.
 */

import Image from "next/image";
import { PROJECTS, planeSrc } from "@/components/work-list";

export default function WorkMobile() {
  return (
    <div className="wmc-carousel" aria-hidden="true">
      {PROJECTS.map((project, index) => (
        <div key={project.slug} className="wmc-slide">

          {/* Full-bleed plane image */}
          <div className="wmc-bg">
            <Image
              src={planeSrc(project.slug)}
              alt=""
              fill
              sizes="100vw"
              style={{ objectFit: "cover", objectPosition: "center" }}
              priority={index === 0}
            />
          </div>

          {/* Ink gradient — text legibility */}
          <div className="wmc-overlay" />

          {/* Position counter */}
          <p className="wmc-counter">
            {String(index + 1).padStart(2, "0")}
            <span className="wmc-counter-sep">/</span>
            {String(PROJECTS.length).padStart(2, "0")}
          </p>

          {/* Text content */}
          <div className="wmc-content">
            <h3 className="wmc-name">{project.name}</h3>
            <p className="wmc-meta">{project.meta}</p>
            <p className="wmc-desc">{project.description}</p>
            {project.figures ? (
              <p className="wmc-figures">{project.figures}</p>
            ) : null}
            <div className="wmc-footer">
              {project.href ? (
                <a
                  className="wmc-link"
                  href={project.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  {project.linkLabel} ↗
                </a>
              ) : (
                <span className="wmc-status">{project.linkLabel}</span>
              )}
            </div>
          </div>

        </div>
      ))}
    </div>
  );
}
