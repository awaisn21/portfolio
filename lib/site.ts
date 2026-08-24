/**
 * Where this site lives.
 *
 * `next/metadata` needs an absolute origin to turn `/` into a canonical URL and
 * a relative image path into an `og:image`. `docs/content.md` — the only source
 * of truth for facts about the owner — does not give a domain, and CLAUDE.md
 * forbids inventing one, so the origin is read from the deployment instead of
 * guessed:
 *
 * 1. `NEXT_PUBLIC_SITE_URL`, if the deployment sets it. This is the one to set
 *    once a custom domain exists.
 * 2. `VERCEL_PROJECT_PRODUCTION_URL`, which Vercel injects at build time and
 *    which is the production hostname of the project, not the per-deploy URL.
 * 3. `http://localhost:3000`, so a local build and the Playwright run in
 *    `scripts/verify.sh` still produce well-formed absolute URLs.
 *
 * The gap is recorded in `docs/blocked.md`: until a domain is added, the
 * canonical URL and the sitemap describe whatever host the build ran on.
 */

const DEV_ORIGIN = "http://localhost:3000";

function resolveSiteUrl(): URL {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return new URL(explicit);

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return new URL(`https://${vercel}`);

  return new URL(DEV_ORIGIN);
}

/** Origin of the deployed site. Pass to `metadataBase`. */
export const siteUrl: URL = resolveSiteUrl();

/** An absolute URL for a path on this site, e.g. `absoluteUrl("/sitemap.xml")`. */
export function absoluteUrl(pathname: string): string {
  return new URL(pathname, siteUrl).href;
}
