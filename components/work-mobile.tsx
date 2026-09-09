"use client";

/**
 * Mobile work — horizontal snap carousel of project cards.
 *
 * Each card is a vertical panel: plane image on top, project copy below.
 * Swipe left/right to move between projects. aria-hidden because WorkList
 * (work-semantics) is always in the DOM as the accessible semantic layer.
 */

import Image from "next/image";
import { PROJECTS, planeSrc } from "@/components/work-list";

export default function WorkMobile() {
  return (
    <div className="wmc-root" aria-hidden="true">
      <div className="wmc-header">
        <span className="wmc-label">Selected Work</span>
        <span className="wmc-count">
          {String(PROJECTS.length).padStart(2, "0")} Projects
        </span>
      </div>

      <div className="wmc-track">
        {PROJECTS.map((project, index) => (
          <div key={project.slug} className="wmc-card">
            {/* Plane image */}
            <div className="wmc-card-img">
              <Image
                src={planeSrc(project.slug)}
                alt=""
                fill
                sizes="80vw"
                style={{ objectFit: "cover", objectPosition: "center" }}
                priority={index === 0}
              />
              <span className="wmc-card-num">
                {String(index + 1).padStart(2, "0")}
              </span>
            </div>

            {/* Text */}
            <div className="wmc-card-body">
              <h3 className="wmc-card-name">{project.name}</h3>
              <p className="wmc-card-meta">{project.meta}</p>
              <p className="wmc-card-desc">{project.description}</p>
              {project.figures ? (
                <p className="wmc-card-figures">{project.figures}</p>
              ) : null}
              <div className="wmc-card-foot">
                {project.href ? (
                  <a
                    className="wmc-card-link"
                    href={project.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {project.linkLabel} ↗
                  </a>
                ) : (
                  <span className="wmc-card-status">{project.linkLabel}</span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
