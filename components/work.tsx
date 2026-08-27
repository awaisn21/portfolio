"use client";

/**
 * Station 3's DOM.
 *
 * The ring itself is meshes in `components/work-ring.tsx`, inside the one
 * canvas. This file is everything a browser and a reader actually touch: the
 * input, the card copy under the ring, the letterbox, and the real list in
 * `components/work-list.tsx` that carries the semantics.
 *
 * The canvas takes no pointer events, so every gesture is caught here and
 * handed to `ringStore`. That also means the ring is driven by one thing: a
 * drag, an arrow key, a focused link and the scroll all move the same index.
 */

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { journey } from "@/components/camera-rig";
import { gsap, ScrollTrigger, useIsomorphicLayoutEffect } from "@/lib/gsap";
import WorkList, { PROJECTS } from "@/components/work-list";
import { ringStore } from "@/components/work-ring";

/**
 * How far the pointer travels to turn the ring by one card.
 *
 * This is the pixel analogue of the ring's own pitch, doubled: a card takes
 * twice the travel it used to, because the old sensitivity overshot and
 * skipped projects.
 */
const DRAG_PER_CARD = 520;

/** A flick carries at most one card past where it was released. */
const FLICK_CAP = 1;
const FLICK_GAIN = 0.18;

/** How long a horizontal wheel gesture may pause before it counts as ended. */
const GESTURE_END = 120;

/**
 * How many viewports the section is, counted in steps.
 *
 * One per project, then a hold where nothing moves and the last project is
 * simply presented, then the release. Kept in step with `--work-steps` in
 * `app/globals.css`, which sets the section's height from the same number.
 */
const WORK_STEPS = PROJECTS.length + 2;

const COMPACT_QUERY = "(max-width: 767px)";
const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The centred project, as a React value the copy below the ring can render. */
function useCentred(): number {
  return useSyncExternalStore(
    (listener) => ringStore.subscribe(listener),
    () => ringStore.getCentred(),
    () => 0,
  );
}

export default function Work() {
  const sectionRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const compact = useMediaQuery(COMPACT_QUERY);
  const reduced = useMediaQuery(REDUCED_QUERY);
  const centred = useCentred();

  const interactive = !compact && !reduced;
  const project = PROJECTS[centred];

  /* --- Drag ------------------------------------------------------------- */

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !interactive) return;

    let pointerId: number | null = null;
    let startX = 0;
    let startPosition = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;

    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      pointerId = event.pointerId;
      startX = event.clientX;
      lastX = event.clientX;
      lastTime = event.timeStamp;
      velocity = 0;
      startPosition = ringStore.position;
      section.setPointerCapture(pointerId);
      section.classList.add("is-dragging");
    };

    const move = (event: PointerEvent) => {
      if (pointerId !== event.pointerId) return;
      const elapsed = Math.max(1, event.timeStamp - lastTime);
      velocity = (event.clientX - lastX) / elapsed;
      lastX = event.clientX;
      lastTime = event.timeStamp;
      // Dragging right brings the previous card toward the centre.
      ringStore.dragTo(startPosition - (event.clientX - startX) / DRAG_PER_CARD);
    };

    const up = (event: PointerEvent) => {
      if (pointerId !== event.pointerId) return;
      section.releasePointerCapture(pointerId);
      section.classList.remove("is-dragging");
      pointerId = null;
      const carry = Math.max(
        -FLICK_CAP,
        Math.min(FLICK_CAP, -velocity * FLICK_GAIN),
      );
      ringStore.settleOn(ringStore.position + carry);
    };

    section.addEventListener("pointerdown", down);
    section.addEventListener("pointermove", move);
    section.addEventListener("pointerup", up);
    section.addEventListener("pointercancel", up);

    return () => {
      section.removeEventListener("pointerdown", down);
      section.removeEventListener("pointermove", move);
      section.removeEventListener("pointerup", up);
      section.removeEventListener("pointercancel", up);
    };
  }, [interactive]);

  /* --- Horizontal wheel. What a trackpad reaches for first. -------------- */

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !interactive) return;

    let ending: number | undefined;

    const onWheel = (event: WheelEvent) => {
      // Vertical scrolling through the section stays entirely untouched: this
      // only claims the gesture when it is more sideways than not.
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();

      // Accumulated into the position directly, so a two finger swipe scrubs
      // the ring continuously instead of stepping it.
      ringStore.dragTo(ringStore.position + event.deltaX / DRAG_PER_CARD);

      window.clearTimeout(ending);
      ending = window.setTimeout(
        () => ringStore.settleOn(ringStore.position),
        GESTURE_END,
      );
    };

    // Not passive: the whole point is to be able to prevent the default on a
    // horizontal gesture.
    section.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      window.clearTimeout(ending);
      section.removeEventListener("wheel", onWheel);
    };
  }, [interactive]);

  /* --- Scroll. A reader who never touches the ring still sees all four. -- */

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !interactive) return;
    let last = -1;
    let frame = 0;
    const watch = () => {
      // The last project stays centred through the hold and the release, so
      // it is presented exactly the way the other three are before the camera
      // moves on.
      const index = Math.min(
        PROJECTS.length - 1,
        Math.floor(journey.work * WORK_STEPS),
      );
      if (index !== last) {
        last = index;
        // While a keyboard reader is inside the list, the list drives the
        // ring. A scroll still settling underneath them must not take the
        // card they just focused away again.
        if (!section.contains(document.activeElement)) {
          ringStore.centre(index);
        }
      }
      frame = requestAnimationFrame(watch);
    };
    frame = requestAnimationFrame(watch);
    return () => cancelAnimationFrame(frame);
  }, [interactive]);

  /* --- The letterbox. An aspect change, scrubbed with the section. -------- */

  useIsomorphicLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const bars = section.querySelectorAll(".letterbox-bar");
    // Read the query here rather than trusting the React value: it is false on
    // the first client render and flips after, and a tween that has already
    // written an inline height does not take it back when it is killed.
    if (window.matchMedia(REDUCED_QUERY).matches) {
      gsap.set(bars, { clearProps: "height" });
      return;
    }
    const tween = gsap.fromTo(
      bars,
      { height: "0vh" },
      {
        height: "6vh",
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top bottom",
          end: "top top",
          scrub: true,
        },
      },
    );

    const exit = gsap.fromTo(
      bars,
      { height: "6vh" },
      {
        height: "0vh",
        ease: "none",
        // Without this the exit tween writes its own start value the moment it
        // is created, so the bars are 6vh tall from the top of the document:
        // the two tweens fight over one property and the later one wins.
        immediateRender: false,
        scrollTrigger: {
          trigger: section,
          start: "bottom bottom",
          end: "bottom top",
          scrub: true,
        },
      },
    );

    return () => {
      tween.scrollTrigger?.kill();
      tween.kill();
      exit.scrollTrigger?.kill();
      exit.kill();
      // Killing a tween leaves whatever it last wrote on the element.
      gsap.set(bars, { clearProps: "height" });
    };
  }, [reduced]);

  /* --- The section's height is decided after hydration. ------------------- */

  useIsomorphicLayoutEffect(() => {
    /*
     * Stacked, the section drops from six viewports to the height of its four
     * cards. The media queries that decide that only resolve on the client, so
     * the document is several thousand pixels shorter than it was when the
     * scroll triggers took their measurements. Left alone they keep scrubbing
     * against the taller page and the last third of every scrubbed timeline —
     * the rail included — is unreachable.
     */
    ScrollTrigger.refresh();
  }, [compact, reduced]);

  /* --- The copy cross-fades as the centre card changes. ------------------- */

  useIsomorphicLayoutEffect(() => {
    const card = cardRef.current;
    if (!card || reduced || compact) return;
    // All four blocks sit in the same grid cell, so this is a real cross-fade
    // rather than a fade of the whole band, and the band's height never moves.
    const blocks = card.querySelectorAll<HTMLElement>(".work-copy");
    const tweens = Array.from(blocks).map((block, index) =>
      gsap.to(block, {
        opacity: index === centred ? 1 : 0,
        duration: 0.28,
        ease: "power2.out",
      }),
    );
    return () => {
      for (const tween of tweens) tween.kill();
    };
  }, [centred, reduced, compact]);

  /* --- Keyboard ----------------------------------------------------------- */

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!interactive) return;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      ringStore.step(1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      ringStore.step(-1);
    }
  };

  return (
    <section
      id="work"
      ref={sectionRef}
      className={`work shell${compact || reduced ? " work-stacked" : ""}`}
      role="region"
      aria-label="Selected work"
      // Focusable programmatically so the arrow keys have somewhere to land;
      // not a tab stop of its own, because the links inside already are.
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      {/* The aspect change. Two bars of --ink, nothing else. */}
      <div className="letterbox" aria-hidden="true">
        <div className="letterbox-bar letterbox-top" />
        <div className="letterbox-bar letterbox-bottom" />
      </div>

      {/* The visual echo of whichever plane is centred. The list below is what
          a screen reader reads, so this is hidden from it rather than said
          twice. */}
      {/* The reserved band. Every project is rendered, stacked in one grid
          cell, so the band is always as tall as the longest copy and the
          layout cannot shift as the ring turns. Only the centred one is
          opaque. */}
      {interactive ? (
        <div className="work-card" ref={cardRef} aria-hidden="true">
          {PROJECTS.map((entry, index) => (
            <div
              className="work-copy"
              key={entry.slug}
              data-active={index === centred ? "" : undefined}
            >
              <h3 className="work-name">{entry.name}</h3>
              <p className="work-meta">{entry.meta}</p>
              <p className="work-description">{entry.description}</p>
              {entry.figures ? (
                <p className="work-figures">{entry.figures}</p>
              ) : null}
              <p className="work-linkline">{entry.linkLabel}</p>
            </div>
          ))}
        </div>
      ) : null}

      {/* The live region is present from the first render and holds the
          project that is already centred, so nothing is announced until the
          ring actually moves. */}
      <p className="work-semantics" aria-live="polite">
        {interactive ? `${project.name} centred` : ""}
      </p>

      <WorkList
        stacked={compact || reduced}
        onItemFocus={(index) => ringStore.centre(index)}
      />
    </section>
  );
}
