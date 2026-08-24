/**
 * The content layer.
 *
 * Every word, link and fact about the owner that appears on this site is
 * transcribed here from `docs/content.md`, which is the only source of truth
 * (see CLAUDE.md). Components import from this module and never hardcode copy.
 *
 * Rules for editing this file:
 * - Do not add a fact that is not in `docs/content.md`. Nothing here may be
 *   invented, inferred or "improved" — copy is transcribed verbatim.
 * - When `docs/content.md` gains a fact, update it there first, then mirror it
 *   here in the same commit.
 * - A field that `docs/content.md` leaves empty is represented as a missing
 *   value (see `Missing` below), never as an empty string and never guessed.
 */

/* -------------------------------------------------------------------------- */
/* Missing values                                                             */
/* -------------------------------------------------------------------------- */

/**
 * A field `docs/content.md` does not yet supply.
 *
 * `todo` carries the visible marker required by CLAUDE.md, so a component that
 * renders a missing field by mistake shows `[[TODO: …]]` rather than silently
 * dropping it or inventing a value. Every `Missing` in this file also has a
 * line in `docs/blocked.md`.
 */
export interface Missing {
  readonly kind: "missing";
  readonly todo: string;
}

const missing = (field: string): Missing => ({
  kind: "missing",
  todo: `[[TODO: ${field}]]`,
});

/** Narrowing helper so components can branch without touching `kind`. */
export function isMissing(value: { kind: string } | null): value is Missing {
  return value !== null && value.kind === "missing";
}

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export interface SocialLink {
  /** The handle exactly as written in `docs/content.md`. */
  readonly handle: string;
  readonly url: string;
  /** Human label for the link, e.g. for `aria-label` or a mono row. */
  readonly label: string;
}

/**
 * Copy that `docs/content.md` still marks `[DRAFT]`.
 *
 * The `[DRAFT]` prefix is an editorial marker, not copy, so `text` holds the
 * sentence with the marker stripped and `isDraft` carries the signal instead.
 */
export interface Prose {
  readonly text: string;
  readonly isDraft: boolean;
}

export interface Profile {
  readonly name: string;
  /** "What you do", one line — the hero's supporting line. */
  readonly oneLiner: string;
  /** The positioning sentence. Still a draft in `docs/content.md`. */
  readonly positioning: Prose;
  readonly location: string;
  readonly email: string;
  readonly socials: readonly SocialLink[];
  /** Marked optional in `docs/content.md` and not supplied. */
  readonly resumeUrl: string | null;
}

/**
 * Where a project can be visited.
 *
 * `private` is a stated fact from `docs/content.md`, not a gap — Innowi's
 * portal is internal to the client. It is deliberately distinct from `Missing`
 * so the work section can say "internal client portal" instead of showing a
 * TODO marker for something that will never have a public URL.
 */
export type ProjectLink =
  | { readonly kind: "url"; readonly href: string }
  | { readonly kind: "private"; readonly note: string }
  | Missing;

export interface Project {
  readonly slug: string;
  readonly name: string;
  /** A parenthetical status from the name in `docs/content.md`, if any. */
  readonly status: string | null;
  readonly description: string;
  readonly role: string;
  readonly stack: string;
  readonly outcome: string;
  readonly link: ProjectLink;
  /**
   * `docs/content.md` supplies no imagery for any project. `docs/design.md`
   * builds the work section from type rather than images for exactly this
   * reason, so this is `null` rather than a `[[TODO: …]]` string — a TODO
   * marker in an `src` would render a broken image and log a console error,
   * which the quality floor in CLAUDE.md forbids.
   */
  readonly image: null;
}

export interface About {
  readonly bio: Prose;
  readonly currentlyWorkingOn: string;
}

/* -------------------------------------------------------------------------- */
/* Content — transcribed from docs/content.md                                 */
/* -------------------------------------------------------------------------- */

export const profile: Profile = {
  name: "Muhammad Awais Nadeem",
  oneLiner:
    "CS student at LUMS building web and mobile products, from a course-review platform to an ecommerce brand.",
  positioning: {
    text: "I ship complete products end to end, not class assignments, across web, mobile, and client work.",
    isDraft: true,
  },
  location: "Lahore, Pakistan",
  email: "awaisnadeem548@gmail.com",
  socials: [
    {
      handle: "awaisn21",
      url: "https://github.com/awaisn21",
      label: "GitHub",
    },
    {
      handle: "awaisnadeem",
      url: "https://www.linkedin.com/in/awaisnadeem",
      label: "LinkedIn",
    },
    {
      handle: "Awais97302060",
      url: "https://x.com/Awais97302060",
      label: "X",
    },
  ],
  resumeUrl: null,
};

export const projects: readonly Project[] = [
  {
    slug: "lumsight",
    name: "LUMSight",
    status: null,
    description:
      "A structured, searchable instructor and course review platform for LUMS students, replacing the old habit of digging through Facebook posts during enrollment.",
    role: "Sole builder — designed and built the full platform independently.",
    stack:
      "Vite, React, TypeScript, Supabase, Resend; deployed on Netlify with a custom domain.",
    outcome:
      "Backed by a dataset of 405 reviews across 127 course sections; course master data reconciled to 243 new courses, 69 new instructors, 711 total rows. Currently in pre-deployment testing, targeting 200 users.",
    link: missing("LUMSight link"),
    image: null,
  },
  {
    slug: "innowi-iso-partner-portal",
    name: "Innowi ISO Partner Portal",
    status: null,
    description:
      "A partner quoting and e-signature portal for Innowi's point-of-sale sales operation, replacing manual spreadsheet-to-PandaDoc quoting with automated, price-locked contracts.",
    role: "Intern — built the full portal end to end.",
    stack:
      "Next.js 15 (App Router), React Server Components, Server Actions, TypeScript (strict), PostgreSQL 17, Supabase (Auth, Storage, Row-Level Security), PandaDoc API with webhooks, Vitest, Playwright, Docker, GitHub Actions, pnpm.",
    outcome:
      "Replaced manual, error-prone spreadsheet quoting with automated pricing, approval, and dual signature-ready contracts (one for the restaurant, one for the partner); enforced data isolation via row-level security and immutable, cent-precision price snapshots at approval time.",
    link: { kind: "private", note: "Not public — internal client portal." },
    image: null,
  },
  {
    slug: "laveor",
    name: "Laveor",
    status: null,
    description:
      "An ecommerce fashion brand, including brand website, product content, and shopping experience.",
    role: "Co-founder and builder — site design, development, and product content.",
    stack: "Built with Claude Code, deployed on Vercel.",
    outcome:
      "Live storefront with a hero carousel, smart nav color-switching, Contact/Shipping/Shopping Guide pages, and full footer restructuring; product video content shot and edited for Instagram.",
    link: { kind: "url", href: "https://shoplaveor.vercel.app" },
    image: null,
  },
  {
    slug: "orynto",
    name: "Orynto",
    status: "in progress",
    description:
      "An email productivity tool built on AI-assisted triage and organization, formerly called Inbox Detox.",
    role: "Sole builder.",
    stack:
      "Next.js 14 (App Router), TypeScript, Prisma/PostgreSQL (Neon), NextAuth v5, BullMQ/Redis (Upstash), Pusher, Stripe, Groq Llama 3.3 70B, shadcn/ui, Tailwind, Zustand, React Query, Recharts; deployed on Vercel.",
    outcome:
      "Gmail and Microsoft Graph integrations built.",
    link: missing("Orynto link"),
    image: null,
  },
];

export const about: About = {
  bio: {
    text: "I'm a CS junior at LUMS with a Computational Finance minor, building products instead of just shipping class projects. My work spans a full-stack review platform used by my own student body, an internal partner portal built for a real company, and an ecommerce brand I run end to end. I'm currently deepening my foundations in algorithms and AI/ML while figuring out which of these ventures is worth going all in on.",
    isDraft: true,
  },
  currentlyWorkingOn:
    "LUMSight (pre-deployment testing) and Orynto (pre-launch).",
};
