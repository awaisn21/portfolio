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

import { useCallback, useEffect, useRef, useState } from "react";
import { createAmbience, type Ambience } from "@/lib/ambience";
import { journey } from "@/components/camera-rig";
import { ringStore } from "@/components/work-ring";

const STORAGE_KEY = "ambience";
const BARS = [0, 1, 2, 3];

export default function SoundToggle() {
  const [playing, setPlaying] = useState(false);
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
    if (playing) {
      instrument().stop();
      setPlaying(false);
      try {
        window.localStorage.setItem(STORAGE_KEY, "off");
      } catch {
        // Private mode, or storage is full. The toggle still works.
      }
      return;
    }
    await enable();
    try {
      window.localStorage.setItem(STORAGE_KEY, "on");
    } catch {
      // As above.
    }
  }, [playing, enable, instrument]);

  /* --- A remembered "on" waits for a gesture, it does not autoplay. ------- */

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }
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
    <button
      type="button"
      className="sound-toggle"
      aria-pressed={playing}
      aria-label={playing ? "Turn ambient sound off" : "Turn ambient sound on"}
      onClick={() => void toggle()}
    >
      <span className="sound-bars" aria-hidden="true">
        {BARS.map((bar) => (
          <span className="sound-bar" key={bar} data-bar={bar} />
        ))}
      </span>
    </button>
  );
}
