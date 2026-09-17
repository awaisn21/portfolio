"use client";

/**
 * Station 4. The last thing on the page, and the only inversion on the site.
 *
 * Every value here comes from `docs/content.md`: the address, the three
 * handles, the city. Nothing is invented and nothing is decorated.
 *
 * The inversion is a scrubbed cross-fade of the ground from `--ink` to
 * `--paper`, timed to land on the same value as the point field's convergence
 * so the plane in the canvas and the page behind it arrive together. It is
 * written as a custom property on the document element rather than as a class,
 * because the rail and the sound toggle are fixed over this section and have
 * to turn over with it.
 *
 * The type does NOT cross-fade with the ground. See `docs/decisions.md`: a
 * continuous path from paper-on-ink to ink-on-paper has to pass through the
 * point where the two are the same colour, so the type arrives after the
 * ground instead, already `--ink`, and is never painted at a contrast a reader
 * could not clear.
 */

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { gsap, ScrollTrigger, useIsomorphicLayoutEffect } from "@/lib/gsap";
import { INVERSION_FROM, INVERSION_TO } from "@/components/camera-rig";

/** Every one of these is transcribed from `docs/content.md`. */
const EMAIL = "awaisnadeem548@gmail.com";

interface Handle {
  readonly service: string;
  readonly handle: string;
  readonly href: string;
}

const HANDLES: readonly Handle[] = [
  {
    service: "LinkedIn",
    handle: "awais-nadeem21",
    href: "https://www.linkedin.com/in/awais-nadeem21",
  },
  { service: "X", handle: "Awais97302060", href: "https://x.com/Awais97302060" },
  { service: "GitHub", handle: "awaisn21", href: "https://github.com/awaisn21" },
];

const PLACE = "Lahore, Pakistan";

/**
 * Read once, at module scope, so the server render and the hydrating render
 * cannot disagree about it.
 */
const YEAR = new Date().getFullYear();

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * The reader's motion preference, as a subscription with a `false` server
 * snapshot, so the first client render already has the right answer.
 */
function useReducedMotion(): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    const media = window.matchMedia(REDUCED_QUERY);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

/** Where the type arrives, in the section's own 0..1. After the ground. */
const TYPE_FROM = 0.55;
const TYPE_TO = 0.74;

export default function Contact() {
  const sectionRef = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const [copied, setCopied] = useState(false);

  const copyEmail = useCallback(() => {
    navigator.clipboard.writeText(EMAIL).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }, []);

  useIsomorphicLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const root = document.documentElement;

    if (reduced) {
      // Already converged and already inverted, with no cross-fade.
      root.style.setProperty("--inversion", "1");
      section.style.setProperty("--arrival", "1");
      return () => {
        root.style.removeProperty("--inversion");
        section.style.removeProperty("--arrival");
      };
    }

    const state = { inversion: 0, arrival: 0 };

    const trigger = ScrollTrigger.create({
      trigger: section,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        const local = self.progress;
        const ground = gsap.utils.clamp(
          0,
          1,
          (local - INVERSION_FROM) / (INVERSION_TO - INVERSION_FROM),
        );
        // The same smoothstep the camera rig runs the convergence through, so
        // the plane and the ground are on the same curve and not merely on the
        // same window.
        state.inversion = ground * ground * (3 - 2 * ground);
        state.arrival = gsap.utils.clamp(
          0,
          1,
          (local - TYPE_FROM) / (TYPE_TO - TYPE_FROM),
        );
        root.style.setProperty("--inversion", String(state.inversion));
        section.style.setProperty("--arrival", String(state.arrival));
      },
    });

    return () => {
      trigger.kill();
      root.style.removeProperty("--inversion");
      section.style.removeProperty("--arrival");
    };
  }, [reduced]);

  return (
    <section
      id="contact"
      ref={sectionRef}
      className="contact"
      aria-label="Contact"
    >
      {/* The ground. It is the only thing that cross-fades. */}
      <div className="contact-hold">
        <div className="contact-ground" aria-hidden="true" />

        <div className="contact-inner shell">
          <p className="contact-eyebrow">04 / Contact</p>

          <p className="contact-headline">Let&rsquo;s talk.</p>

          {/* Click copies the address; the label flips to "Copied" for 1.8s.
              Two spans let the browser break at the @ on narrow viewports
              rather than mid-word. */}
          <button
            className="contact-email"
            onClick={copyEmail}
            aria-label={copied ? "Email copied" : "Copy email address"}
            type="button"
          >
            <span className="contact-email-user">{EMAIL.split("@")[0]}</span>
            <span className="contact-email-host">{`@${EMAIL.split("@")[1]}`}</span>
            <span className="contact-copied" aria-live="polite">
              {copied ? "Copied" : "Copy"}
            </span>
          </button>

          <ul className="contact-handles">
            {HANDLES.map((entry) => (
              <li key={entry.service}>
                <a
                  className="contact-handle"
                  href={entry.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span className="contact-service">{entry.service}</span>
                  <span className="contact-name">{entry.handle}</span>
                  <span className="contact-away" aria-hidden="true" />
                  <span className="visually-hidden">opens in a new tab</span>
                </a>
              </li>
            ))}
          </ul>

          <p className="contact-foot">
            <span>{PLACE}</span>
            <span>{YEAR}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
