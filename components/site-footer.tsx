/**
 * The footer.
 *
 * `docs/design.md`: "The footer is one hairline and one line of mono text."
 * That is the whole specification, and this is the whole component. It sits
 * outside `<main>` so it is a real `contentinfo` landmark rather than a
 * generic block.
 *
 * Both facts on the line come from `lib/content.ts`; nothing here is invented.
 */

import { profile } from "@/lib/content";

export default function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-content px-[var(--gutter)]">
      <p className="border-t border-hairline py-lg font-mono text-meta uppercase text-ash">
        {profile.name} — {profile.location}
      </p>
    </footer>
  );
}
