"use client";

/**
 * Selected work.
 *
 * `docs/design.md`: "a stack of four full-width plates rather than a grid of
 * cards: each plate is a `--slate` panel holding the project name at
 * `--text-h3`, the one-line description, and a mono row of role / stack /
 * outcome, with the link as the plate's only interactive target. Plates are
 * typographic, not image-led — `docs/content.md` supplies no project imagery,
 * so the design must not depend on it."
 *
 * Copy comes from `lib/content.ts` only; nothing here invents a fact about a
 * project. Motion comes from `lib/motion.ts` only — no component writes a
 * duration, an easing curve or a delay.
 *
 * A project whose `Link:` is empty in `docs/content.md` renders the visible
 * `[[TODO: …]]` marker CLAUDE.md requires rather than a guessed URL, and has a
 * line in `docs/blocked.md`.
 */

import { motion } from "motion/react";
import { isMissing, projects, type Project } from "@/lib/content";
import { useReducedMotionSafe } from "@/lib/motion";

/** The visible label for an outbound link: the host, without a `www.` prefix. */
function hostOf(href: string): string {
  return new URL(href).host.replace(/^www\./, "");
}

/* -------------------------------------------------------------------------- */
/* Plate parts                                                                */
/* -------------------------------------------------------------------------- */

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-3xs sm:grid-cols-[var(--spacing-2xl)_1fr] sm:gap-sm">
      <dt className="font-mono text-meta uppercase text-ash">{label}</dt>
      <dd className="max-w-measure break-words font-mono text-small text-ash">
        {value}
      </dd>
    </div>
  );
}

function PlateBody({ project }: { project: Project }) {
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-sm gap-y-2xs">
        <h3 className="font-display text-h3 text-chalk">{project.name}</h3>
        {project.status !== null && (
          <span className="font-mono text-meta uppercase text-ash">
            {project.status}
          </span>
        )}
      </div>

      <p className="mt-sm max-w-measure text-body text-chalk">
        {project.description}
      </p>

      <dl className="mt-md grid gap-xs">
        <MetaRow label="Role" value={project.role} />
        <MetaRow label="Stack" value={project.stack} />
        <MetaRow label="Outcome" value={project.outcome} />
      </dl>
    </>
  );
}

/**
 * The last line of a plate.
 *
 * Three states, because `docs/content.md` gives three: a real URL, a stated
 * fact that there will never be one, and a gap. Only the first is interactive.
 */
function LinkLine({ project }: { project: Project }) {
  const { link } = project;

  if (link.kind === "url") {
    return (
      <p className="mt-lg flex items-center gap-2xs font-mono text-meta uppercase text-chalk transition-colors duration-[var(--dur-micro)] ease-inout group-hover:text-sodium">
        Open {hostOf(link.href)}
        <span aria-hidden="true">↗</span>
      </p>
    );
  }

  if (isMissing(link)) {
    return (
      <p className="mt-lg font-mono text-meta uppercase text-ash">{link.todo}</p>
    );
  }

  return (
    <p className="mt-lg font-mono text-meta uppercase text-ash">{link.note}</p>
  );
}

/* -------------------------------------------------------------------------- */
/* The plate                                                                  */
/* -------------------------------------------------------------------------- */

const PLATE =
  "block rounded-lg border border-hairline bg-slate p-md transition-colors duration-[var(--dur-micro)] ease-inout sm:p-lg";

function Plate({ project }: { project: Project }) {
  const body = (
    <>
      <PlateBody project={project} />
      <LinkLine project={project} />
    </>
  );

  if (project.link.kind === "url") {
    return (
      <a
        href={project.link.href}
        target="_blank"
        rel="noopener noreferrer"
        // The whole plate is the target rather than the link line alone: it
        // keeps the tap area well above 44px and puts the focus ring around
        // the thing being opened. `docs/design.md` allows one interactive
        // target per plate, and this is it.
        className={`group ${PLATE} hover:border-sodium`}
      >
        {body}
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    );
  }

  return <div className={PLATE}>{body}</div>;
}

/* -------------------------------------------------------------------------- */
/* The section                                                                */
/* -------------------------------------------------------------------------- */

export default function SelectedWork() {
  const m = useReducedMotionSafe();

  return (
    // The section arrives on mount rather than on `whileInView`. A scroll
    // reveal here strands content: an IntersectionObserver reports the state a
    // plate is in, not the states it passed through, so a plate jumped over —
    // by an anchor, by restored scroll position, or by a full-page screenshot,
    // which Chromium captures without scrolling at all — stays at opacity 0
    // permanently. That blanks the work section in `screenshots/*.png`, which
    // is the repo's own review artifact and T10's input. The signature
    // aperture is where this site spends its scroll; `docs/design.md` asks the
    // plates to stay quiet, so they cost nothing by arriving with the page.
    <motion.section
      id="work"
      aria-labelledby="work-heading"
      variants={m.staggerFor(projects.length + 1)}
      initial="hidden"
      animate="visible"
      className="mx-auto w-full max-w-content px-[var(--gutter)] py-[var(--section-gap)]"
    >
      <motion.h2
        id="work-heading"
        variants={m.fadeUp}
        className="font-display text-h2 text-chalk"
      >
        Selected work
      </motion.h2>

      <ul className="mt-xl flex flex-col gap-md">
        {projects.map((project) => (
          <motion.li key={project.slug} variants={m.fadeUp}>
            <Plate project={project} />
          </motion.li>
        ))}
      </ul>
    </motion.section>
  );
}
