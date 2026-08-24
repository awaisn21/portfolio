"use client";

/**
 * Contact.
 *
 * `docs/design.md`: "**Contact** closes as one `--slate` block: the email as a
 * real `mailto:` set at `--text-h3`, then GitHub, LinkedIn and X as a mono
 * row."
 *
 * The address is shown in full rather than hidden behind a label — the hero's
 * button already says "Email Awais"; this is the place the address can be read
 * and copied.
 *
 * Copy comes from `lib/content.ts` only. Motion comes from `lib/motion.ts`
 * only — nothing here writes a duration, an easing curve or a delay.
 */

import { motion } from "motion/react";
import { profile } from "@/lib/content";
import { useReducedMotionSafe } from "@/lib/motion";

/**
 * The address, with one break opportunity after the `@`.
 *
 * An email is a single unbroken word, so at 375px `--text-h3` overflows its
 * block and the browser breaks it at an arbitrary character ("gmail.co / m").
 * A `<wbr>` moves that break to the only place it reads correctly. It inserts
 * no character, so the text content is still the address verbatim.
 */
function Address({ email }: { email: string }) {
  const at = email.indexOf("@");
  if (at === -1) return <>{email}</>;

  return (
    <>
      {email.slice(0, at + 1)}
      <wbr />
      {email.slice(at + 1)}
    </>
  );
}

export default function Contact() {
  const m = useReducedMotionSafe();

  return (
    // On mount, not on scroll — same reason as the work and about sections.
    <motion.section
      id="contact"
      aria-labelledby="contact-heading"
      variants={m.stagger}
      initial="hidden"
      animate="visible"
      className="mx-auto w-full max-w-content px-[var(--gutter)] py-[var(--section-gap)]"
    >
      <motion.h2
        id="contact-heading"
        variants={m.fadeUp}
        className="font-display text-h2 text-chalk"
      >
        Contact
      </motion.h2>

      <motion.div
        variants={m.fadeUp}
        className="mt-xl rounded-lg border border-hairline bg-slate p-md sm:p-lg"
      >
        <a
          href={`mailto:${profile.email}`}
          // `--text-h3` on one line is a 25px box at 768px and 37px at 1440px
          // — well under the 44px tap target floor, and the address only
          // cleared it at 375px by accident, where it happens to wrap to two
          // lines. `py-xs` pads the hit area to ~49px at every viewport and
          // `-my-xs` pulls the box back by the same amount, so the block's
          // internal rhythm is unchanged and only the target grows.
          className="-my-xs inline-block break-words py-xs font-display text-h3 text-chalk transition-colors duration-[var(--dur-micro)] ease-inout hover:text-sodium"
        >
          <Address email={profile.email} />
        </a>

        <ul className="mt-lg flex flex-wrap gap-x-lg gap-y-2xs">
          {profile.socials.map((social) => (
            <li key={social.label}>
              <a
                href={social.url}
                target="_blank"
                rel="noopener noreferrer"
                // `py-sm` on a `--text-meta` line clears the 44px tap target
                // floor without a hardcoded height.
                className="inline-flex items-baseline gap-2xs py-sm font-mono text-meta uppercase text-chalk transition-colors duration-[var(--dur-micro)] ease-inout hover:text-sodium"
              >
                {social.label}
                <span className="text-ash">{social.handle}</span>
                <span aria-hidden="true">↗</span>
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>

        <p className="mt-md font-mono text-meta uppercase text-ash">
          {profile.location}
        </p>
      </motion.div>
    </motion.section>
  );
}
