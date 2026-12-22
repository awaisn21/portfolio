"use client";

/**
 * Station 3's semantics.
 *
 * The ring in `components/work-ring.tsx` is meshes: visual only, invisible to a
 * screen reader and to a crawler. This list is the real thing — four items,
 * each with a heading, its metadata, its description and a real link — and it
 * is always in the accessibility tree. It is never `display: none` and never
 * `visibility: hidden`; on desktop it is clipped to a pixel, and under 768px it
 * *is* the section, images and all, because a draggable ring on a phone fights
 * the browser's own gestures.
 *
 * Focusing an item centres that plane in the ring, so a keyboard reader drives
 * the same thing a dragging reader does.
 */

import Image from "next/image";

export interface Project {
  readonly slug: string;
  readonly name: string;
  /** Year, role and stack, as one mono line. */
  readonly meta: string;
  readonly description: string;
  /** The numbers, in tabular figures. */
  readonly figures?: string;
  /** Orynto is not shipped, so it carries a status rather than a link. */
  readonly href?: string;
  readonly linkLabel: string;
  /** Modal: what Awais specifically did on this project. */
  readonly role: string;
  /** Modal: one sentence — what was broken or missing before this existed. */
  readonly problem: string;
  /** Modal: what was built to fix it, in 1-2 sentences. */
  readonly built: string;
  /** Modal: tech tags rendered as pills. */
  readonly stack: readonly string[];
}

/*
 * The order is the ring's order and the list's order, and it is the only
 * place either is decided. The ring maths read the index; nothing else here
 * knows or cares which project sits where.
 */
export const PROJECTS: readonly Project[] = [
  {
    slug: "lumsight",
    name: "LUMSIGHT",
    meta: "2026 / SOLE BUILDER / VITE, REACT, TS, SUPABASE",
    description:
      "A structured, searchable instructor and course review platform for LUMS students, replacing the habit of digging through Facebook posts during enrollment.",
    figures: "800+ REVIEWS / 500+ Instructors / 700+ Courses",
    href: "https://lumsight.me",
    linkLabel: "lumsight.me",
    role: "Sole builder",
    problem: "LUMS has no official review system. Students make enrollment decisions from Facebook comment threads.",
    built: "Scraped and structured the initial dataset from community posts, built Supabase full-text search weighted across course, instructor, and review body, then opened community submissions.",
    stack: ["Vite", "React", "TypeScript", "Supabase"],
  },
  {
    slug: "laveor",
    name: "LAVEOR",
    meta: "2026 / CO-FOUNDER / REACT, VITE, SHOPIFY HEADLESS",
    description:
      "A premium leather goods brand on custom headless commerce. Shopify runs the backend, the storefront is a single-page React app built for a minimal, editorial shopping experience.",
    figures: "2 PRODUCTS / 8 VARIANTS LIVE",
    href: "https://laveor.com",
    linkLabel: "laveor.com",
    role: "Co-founder, sole engineer",
    problem: "A premium brand needs a storefront that matches its aesthetic. No off-the-shelf Shopify theme does that.",
    built: "Custom React storefront against the Shopify Storefront API: custom cart with optimistic UI, instant variant switching, no layout shift on navigation. Shopify runs inventory and checkout invisibly in the background.",
    stack: ["React", "Vite", "Shopify Storefront API"],
  },
  {
    slug: "innowi",
    name: "INNOWI Partner Portal",
    meta: "2026 / INTERN, FULL BUILD / NEXT 15, POSTGRES, PANDADOC",
    description:
      "A partner quoting and e-signature portal for Innowi, replacing manual spreadsheets with automated, price-locked contracts, partner-level security, and precise pricing snapshots captured at approval for every deal.",
    href: "https://isoweb.innowi.com",
    linkLabel: "isoweb.innowi.com",
    role: "Intern, full build",
    problem: "Partners configured quotes in spreadsheets and sent PDFs over email. No pricing integrity, no e-signature, no audit trail.",
    built: "Full quoting flow with pricing snapshots frozen at the moment of partner approval, PandaDoc e-signature handoff, and role-gated access by partner tier. Built solo over an internship.",
    stack: ["Next.js 15", "PostgreSQL", "PandaDoc", "NextAuth"],
  },
  {
    slug: "orynto",
    name: "ORYNTO",
    meta: "2026 / FOUNDER / NEXT 16, POSTGRES, GROQ LLAMA 3.3",
    description:
      "An AI inbox agent that syncs your mail, classifies it, catches deadlines, and hands you one daily briefing instead of a backlog.",
    figures: "2 ECOSYSTEMS INTEGRATED",
    linkLabel: "IN BUILD",
    role: "Founder",
    problem: "Email is a backlog. No existing tool reads it for you and surfaces only what actually matters.",
    built: "OAuth sync for Gmail and Outlook, a Llama 3.3 classification pipeline via Groq, and a structured daily briefing output. The core work is prompt engineering for consistent JSON at inbox scale without fine-tuning.",
    stack: ["Next.js 16", "PostgreSQL", "Groq", "Llama 3.3"],
  },
];

/** The plate for a project. 1200x800, already monochrome, never tinted. */
export function planeSrc(slug: string): string {
  return `/planes/${slug}.webp`;
}

/**
 * `onItemFocus` rather than reaching for the ring directly: the ring imports
 * `PROJECTS` from this file, so importing the ring back would be a cycle, and
 * Next's prerender fails on it with a temporal dead zone error. `work.tsx`
 * owns both and wires them together.
 */
export default function WorkList({
  stacked,
  onItemFocus,
}: {
  stacked: boolean;
  onItemFocus?: (index: number) => void;
}) {
  return (
    <ul className={stacked ? "work-stack" : "work-semantics"}>
      {PROJECTS.map((project, index) => (
        <li className="work-item" key={project.slug}>
          {stacked ? (
            <Image
              className="work-plate"
              src={planeSrc(project.slug)}
              alt={`${project.name} interface`}
              width={1200}
              height={800}
              sizes="100vw"
            />
          ) : null}

          <h3 className="work-name">{project.name}</h3>
          <p className="work-meta">{project.meta}</p>
          <p className="work-description">{project.description}</p>
          {project.figures ? (
            <p className="work-figures">{project.figures}</p>
          ) : null}

          {project.href ? (
            <a
              className="work-link"
              href={project.href}
              // Focusing an item centres its plane, so the ring follows the
              // keyboard the same way it follows a drag.
              onFocus={() => onItemFocus?.(index)}
            >
              {project.linkLabel}
            </a>
          ) : (
            <span className="work-status">{project.linkLabel}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
