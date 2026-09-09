"use client";

/**
 * The sound toggle.
 *
 * Four bars in the top right that move while the bed is playing and sit flat
 * when it is not. A real button, so it is reachable, pressable and announced
 * without any help.
 *
 * It never autoplays. The AudioContext does not exist until the first click,
 * and the browser's own gesture requirement is not something this works
 * around. A returning reader who turned it on last time has that remembered,
 * but the bed still waits for them to touch the page before it starts.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createAmbience, type Ambience } from "@/lib/ambience";
import { journey } from "@/components/camera-rig";
import { ringStore } from "@/components/work-ring";

const STORAGE_KEY = "ambience";
/** Stored alongside the preference, so the hint is shown once per device. */
const HINT_KEY = "ambience-hint";

/** The hint waits for the page to settle, holds, and goes. */
const HINT_DELAY = 2000;
const HINT_HOLD = 4000;

/**
 * The invitation is the only thing that tells a reader there is sound here, and
 * it is gated on still being in the hero. At 2.5s it was landing after a good
 * number of readers had already started scrolling, so it was never seen. Short
 * enough now to beat a scroll; still behind the eyebrow, so it does not arrive
 * on top of the first paint.
 */
const INVITE_DELAY = 800;

/**
 * How far a pointer may travel between down and up and still count as a tap.
 *
 * Anything further was a drag or a text selection, and starting audio on
 * either would be indistinguishable from autoplay to the person doing it.
 */
const TAP_SLOP = 8;

function remember(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode, or storage is full. Everything still works.
  }
}

/** Never changes; the invitation is decided once, on the client. */
const noSubscription = () => () => {};

/**
 * Whether this reader is owed the invitation at all.
 *
 * Every visit, not once per device: the offer is cheap, it costs nothing to
 * decline, and someone arriving with the sound off has no other way of knowing
 * there is any. It is withdrawn only while the sound is already playing, and
 * under reduced motion, where there is no pulse and no catcher.
 *
 * Read through `useSyncExternalStore` rather than an effect so the server and
 * the first hydrating render both say no, and the browser's answer arrives
 * without a second state write.
 */
function useInvitationOffered(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

function recall(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export default function SoundToggle() {
  const [playing, setPlaying] = useState(false);
  const [hint, setHint] = useState(false);
  /** The hero catcher: offered once per device, and gone the moment it is used. */
  const offered = useInvitationOffered();
  const [taken, setTaken] = useState(false);
  const [invitationVisible, setInvitationVisible] = useState(false);
  // Within a page view it goes on first use and does not come back; the next
  // load offers it again.
  const inviting = offered && !taken && !playing;
  const ambience = useRef<Ambience | null>(null);

  /** Built on first use, never at module scope and never on mount. */
  const instrument = useCallback(() => {
    ambience.current ??= createAmbience();
    return ambience.current;
  }, []);

  const enable = useCallback(async () => {
    await instrument().start();
    setPlaying(true);
  }, [instrument]);

  const toggle = useCallback(async () => {
    // The hint and the invitation have both served their purpose the moment
    // the button is used. Only the hint is remembered across visits.
    setHint(false);
    setTaken(true);
    setInvitationVisible(false);
    remember(HINT_KEY, "seen");

    if (playing) {
      instrument().stop();
      setPlaying(false);
      remember(STORAGE_KEY, "off");
      return;
    }
    await enable();
    remember(STORAGE_KEY, "on");
  }, [playing, enable, instrument]);

  /* --- A remembered "on" waits for a gesture, it does not autoplay. ------- */

  useEffect(() => {
    const stored = recall(STORAGE_KEY);
    // Never set, or set to off: nothing is armed, and the reader has to click
    // the button itself.
    if (stored !== "on") return;

    const onGesture = () => {
      void enable();
    };
    // `once` on each: the first real interaction starts it and then these are
    // gone. No timer, no load-time start, no way for this to fire on its own.
    window.addEventListener("pointerdown", onGesture, { once: true });
    window.addEventListener("keydown", onGesture, { once: true });

    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, [enable]);

  /* --- The hint. Once per device, and only for a first visit. ------------- */

  useEffect(() => {
    // Nothing to say if they have seen it, if they have already made a
    // choice, or if they asked for less motion.
    if (recall(HINT_KEY) === "seen") return;
    if (recall(STORAGE_KEY) !== null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const show = window.setTimeout(() => setHint(true), HINT_DELAY);
    const hide = window.setTimeout(() => {
      setHint(false);
      remember(HINT_KEY, "seen");
    }, HINT_DELAY + HINT_HOLD);

    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, []);

  /* --- The hero's invitation, and the catcher under it. ------------------- */

  useEffect(() => {
    // It waits, so it never competes with the name arriving.
    if (!inviting) return;
    const show = window.setTimeout(() => setInvitationVisible(true), INVITE_DELAY);
    return () => window.clearTimeout(show);
  }, [inviting]);

  const accept = useCallback(async () => {
    // The catcher exists once per page view. It goes before the audio starts,
    // so there is no window in which a second tap could reach it.
    setTaken(true);
    setInvitationVisible(false);
    setHint(false);
    remember(HINT_KEY, "seen");
    await enable();
    remember(STORAGE_KEY, "on");
  }, [enable]);

  /* --- Scroll depth opens the low-pass. ---------------------------------- */

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const feed = () => {
      ambience.current?.setDepth(journey.progress);
      frame = requestAnimationFrame(feed);
    };
    frame = requestAnimationFrame(feed);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  /* --- A mark when the ring settles on a new card. ------------------------ */

  useEffect(() => {
    if (!playing) return;
    const unsubscribe = ringStore.subscribe(() => ambience.current?.tick());
    return () => {
      unsubscribe();
    };
  }, [playing]);

  /* --- Teardown ----------------------------------------------------------- */

  useEffect(() => {
    return () => {
      ambience.current?.dispose();
      ambience.current = null;
    };
  }, []);

  return (
    <>
      {inviting ? (
        <HeroInvitation visible={invitationVisible} onAccept={() => void accept()} />
      ) : null}

      <div className="sound">
      <button
        type="button"
        className="sound-toggle"
        aria-pressed={playing}
        aria-label={playing ? "Turn off sound" : "Turn on sound"}
        onClick={() => void toggle()}
      >
        {/* Both marks are always present and cross-fade between them, so the
            control never swaps or jumps. */}
        {/* The icon says what a click will do, not what is currently true.
            The name for that is the aria-label, so there is no text beside it
            repeating the same thing. */}
        <span className="sound-mark" aria-hidden="true">
          <span className="sound-play" />
          <span className="sound-mute" />
        </span>
      </button>

      {/* The button already announces itself, so this is decoration for the
          eye only. */}
      <p className="sound-hint" data-shown={hint ? "" : undefined} aria-hidden="true">
        Play for sound
      </p>
      </div>
    </>
  );
}

/**
 * The invitation, and the layer that catches a tap for it.
 *
 * The catcher is a full-viewport layer that is only live while the hero is on
 * screen and only accepts a clean tap. It sits below every real control, so a
 * click on the skip link, the toggle or a project link reaches that control
 * rather than this; and it goes inert the moment the hero scrolls away, so it
 * can never take a ring drag.
 */
function HeroInvitation({
  visible,
  onAccept,
}: {
  visible: boolean;
  onAccept: () => void;
}) {
  const [inHero, setInHero] = useState(true);
  const down = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const hero = document.querySelector(".hero");
    if (!hero) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInHero(entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  // Enter or Space, for a keyboard reader who has not tabbed to anything yet.
  // Only when nothing is focused: a control that has focus keeps its own keys,
  // and Space goes back to scrolling the moment this is used or scrolled past.
  useEffect(() => {
    if (!inHero) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const active = document.activeElement;
      const idle =
        !active ||
        active === document.body ||
        active.id === "main" ||
        active.classList.contains("hero");
      if (!idle) return;
      event.preventDefault();
      onAccept();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inHero, onAccept]);

  const onPointerDown = (event: React.PointerEvent) => {
    down.current = { x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: React.PointerEvent) => {
    const start = down.current;
    down.current = null;
    if (!start) return;
    // A drag or a text selection is not an invitation being accepted.
    const travelled = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    if (travelled > TAP_SLOP) return;
    onAccept();
  };

  return (
    <>
      <div
        className="sound-catcher"
        data-live={inHero ? "" : undefined}
        aria-hidden="true"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          down.current = null;
        }}
      />
      {/*
        A real button rather than a decorated paragraph. It is the one thing on
        the hero asking to be clicked, so it takes focus, takes Enter and Space
        natively, and carries the site's own focus ring without simulating one.
      */}
      <button
        type="button"
        className="sound-invitation"
        data-shown={visible && inHero ? "" : undefined}
        aria-label="Turn ambient sound on"
        onClick={onAccept}
      >
        <span className="sound-invitation-mark" aria-hidden="true" />
        <span className="sound-invitation-full">Tap anywhere to turn on sound</span>
        <span className="sound-invitation-short">Tap for sound</span>
      </button>
    </>
  );
}
