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
  /** Modal: deeper paragraph — the how, the decisions, what was hard. */
  readonly detail: string;
  /** Modal: 2–3 short facts worth surfacing that aren't on the card. */
  readonly highlights: readonly string[];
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
    detail:
      "LUMS has no official course feedback system — enrollment decisions live in Facebook comment threads. I seeded the initial dataset by parsing those posts, normalising them into structured records, then opened submissions to the student body. Search runs on Supabase full-text with weighted ranking across course name, instructor, and review body. The whole thing is community-driven with no admin layer; every decision was about removing friction between a student and the review they needed.",
    highlights: [
      "Sole builder — data pipeline, backend, and frontend",
      "Full-text search returning results in under 200 ms",
      "Fills a gap LUMS administration never addressed",
    ],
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
    detail:
      "Shopify handles inventory, checkout, and fulfilment — nothing visible comes from it. The storefront is built against the Storefront API: custom cart, variant picker, product pages, all in React. The constraint was editorial pace at commerce speed: no layout shift on navigation, instant variant switching, a checkout flow that doesn't interrupt the visual language. Every pixel is ours.",
    highlights: [
      "Headless — Shopify runs the backend, we own every rendered pixel",
      "Custom cart with optimistic UI and instant variant updates",
      "Live with real orders from day one",
    ],
  },
  {
    slug: "innowi",
    name: "INNOWI Partner Portal",
    meta: "2026 / INTERN, FULL BUILD / NEXT 15, POSTGRES, PANDADOC",
    description:
      "A partner quoting and e-signature portal for Innowi, replacing manual spreadsheets with automated, price-locked contracts, partner-level security, and precise pricing snapshots captured at approval for every deal.",
    href: "https://isoweb.innowi.com",
    linkLabel: "isoweb.innowi.com",
    detail:
      "Built solo during an internship. The hard problem was pricing integrity: a signed contract has to reflect exactly what the partner saw at approval — future price changes can never retroactively alter it. I solved this with snapshots: every line item is captured and frozen the moment the partner submits. The rest of the flow — quote configuration, PandaDoc e-signature handoff, role-gated access by partner tier — came together around that constraint.",
    highlights: [
      "Replaced a manual spreadsheet-and-email quoting process end-to-end",
      "Price snapshots locked at approval — retroactive changes can't touch signed deals",
      "Quote-to-e-signature in a single session via PandaDoc",
    ],
  },
  {
    slug: "orynto",
    name: "ORYNTO",
    meta: "2026 / FOUNDER / NEXT 14, POSTGRES, GROQ LLAMA 3.3",
    description:
      "An AI inbox agent that syncs your mail, classifies it, catches deadlines, and hands you one daily briefing instead of a backlog.",
    figures: "2 ECOSYSTEMS INTEGRATED",
    linkLabel: "IN BUILD",
    detail:
      "Connects to Gmail and Outlook over OAuth, syncs continuously, and runs each message through a Groq Llama 3.3 classification pipeline. The output is one structured daily briefing: deadlines surfaced, threads grouped, noise stripped. The real work is prompt engineering — getting consistent, structured JSON from a chat model at inbox scale without fine-tuning. The goal is an agent you forget about until it tells you something that matters.",
    highlights: [
      "Gmail and Outlook both integrated via OAuth",
      "LLM classification prompt-engineered for structured output at scale",
      "One daily briefing replaces the open-tab backlog habit",
    ],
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
