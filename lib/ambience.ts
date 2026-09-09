/**
 * The ambient bed.
 *
 * Procedural: no audio files, no library, nothing fetched. Nothing here
 * touches the Web Audio API until `start()` is called, and `start()` is only
 * ever called from a real user gesture. Constructing an `AudioContext` at
 * module scope is how a site ends up making noise at someone uninvited, so
 * this module does not have one until it is asked.
 *
 * What it is: a pipe organ in a large dark room, moving slowly through four
 * chords, with a quiet arpeggio underneath. What it is not, and what an
 * earlier version of this was: sustained detuned triangles at a constant
 * level, which is engine noise.
 *
 * Four things carry it, and all four are needed:
 * - Harmony that moves. One chord forever is furniture.
 * - Organ rather than pad. A triangle is one weak harmonic; an organ is many
 *   partials at fixed ratios, which is what gives it body.
 * - Breath. Every chord swells and recedes, and every third or fourth cycle
 *   drops to near silence. Recovery from nothing is most of the effect.
 * - Space. A generated convolution tail, so it is a room rather than a cabin.
 */

/* -------------------------------------------------------------------------- */
/* The piece                                                                  */
/* -------------------------------------------------------------------------- */

/** D. Everything else is an offset in semitones from here. */
const ROOT = 146.83;

/**
 * Four chords, in order, looping.
 *
 * The voicings overlap deliberately: some notes hold across a change and
 * others move, which is what makes a progression sound written rather than
 * generated.
 */
const CHORDS: readonly (readonly number[])[] = [
  [0, 3, 7, 12], // i, Dm
  [-4, 0, 3, 8], // VI, Bb
  [-9, 3, 7, 15], // III, F
  [-7, 5, 8, 12], // iv, Gm
];

/** The organ. Sines at fixed ratios; the shape of the sound is this table. */
const PARTIALS: readonly { ratio: number; gain: number }[] = [
  { ratio: 0.5, gain: 0.22 }, // the sub octave, the weight
  { ratio: 1, gain: 1 },
  { ratio: 2, gain: 0.45 },
  { ratio: 3, gain: 0.28 },
  { ratio: 4, gain: 0.16 },
  { ratio: 6, gain: 0.08 },
  { ratio: 8, gain: 0.05 },
];

/** How long a chord is held, and how long two of them overlap. */
const HOLD_MIN = 24;
const HOLD_MAX = 32;
const CROSSFADE = 7;

/** The swell. Nothing arrives instantly and nothing sits still. */
const ATTACK_MIN = 6;
const ATTACK_MAX = 9;
const SUSTAIN_OF_PEAK = 0.4;

/**
 * The entry, and only the entry.
 *
 * A six second swell into the first chord means someone who has just clicked
 * hears nothing and concludes it is broken. So the first chord opens quickly
 * and already part way up; every chord after it keeps the slow swell, and the
 * bed still breathes.
 */
const ENTRY_ATTACK = 1.2;
const ENTRY_FROM = 0.55;

/** Every third or fourth cycle, the room empties for a few seconds. */
const HUSH_EVERY = 3;
/** Never in the first minute: an early silence reads as a fault, not a choice. */
const HUSH_NOT_BEFORE = 60;
const HUSH_GAIN = 0.03;
const HUSH_MIN = 4;
const HUSH_MAX = 6;

/** The arpeggio: present, never in front. */
const ARP_INTERVAL_MIN = 1.6;
const ARP_INTERVAL_MAX = 2;
const ARP_GAIN = 0.35;
const ARP_DECAY_MIN = 2.5;
const ARP_DECAY_MAX = 4;
/** Machine perfect repetition reads as a loop, so a note is dropped. */
const ARP_SKIP_EVERY = 4;

/** The room. */
const IMPULSE_SECONDS = 7;
const IMPULSE_DECAY = 2.8;

/** What scroll depth moves. */
const CUTOFF_CLOSED = 260;
const CUTOFF_OPEN = 3400;
const WET_FAR = 0.65;
const WET_NEAR = 0.4;
const ARP_FADE_FROM = 0.15;
const ARP_FADE_TO = 0.4;

/** Quiet. This sits under a page, it does not perform. */
const MASTER = 0.13;
const FADE_IN = 2.4;
const FADE_OUT = 0.8;

/** How long the filter takes to follow the reader. Slow, so it never chases. */
const DEPTH_GLIDE = 0.5;

/** The tick played when the ring settles on a new card. */
const TICK_HZ = 1320;
const TICK_GAIN = 0.14;
const TICK_DECAY = 0.22;

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const semitone = (n: number) => ROOT * Math.pow(2, n / 12);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/* -------------------------------------------------------------------------- */
/* The room                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * A stereo impulse response built from decaying noise.
 *
 * The high end is rolled off along the tail so the room is dark rather than
 * glassy: a bright tail on a bed this slow reads as a plate reverb sitting on
 * top of the music instead of the space it is played in.
 */
function impulse(context: AudioContext): AudioBuffer {
  const length = Math.floor(context.sampleRate * IMPULSE_SECONDS);
  const buffer = context.createBuffer(2, length, context.sampleRate);

  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const decay = Math.pow(1 - t, IMPULSE_DECAY);
      // A one pole lowpass that closes as the tail decays.
      const coefficient = 0.22 - 0.16 * t;
      low += coefficient * ((Math.random() * 2 - 1) - low);
      data[i] = low * decay;
    }
  }
  return buffer;
}

/* -------------------------------------------------------------------------- */
/* The instrument                                                             */
/* -------------------------------------------------------------------------- */

export interface Ambience {
  /** Begins the bed. Must be called from a user gesture. */
  start(): Promise<void>;
  /** Fades out and suspends, keeping the graph for a cheap restart. */
  stop(): void;
  /** 0 at the top of the page, 1 at the bottom. */
  setDepth(depth: number): void;
  /** A short mark, for when the ring settles on a new card. */
  tick(): void;
  /** Tears the whole thing down. */
  dispose(): void;
  readonly playing: boolean;
}

type Graph = {
  context: AudioContext;
  master: GainNode;
  filter: BiquadFilterNode;
  dry: GainNode;
  wet: GainNode;
  reverb: ConvolverNode;
  breath: OscillatorNode;
  arpBus: GainNode;
};

/** One chord's worth of oscillators, discarded when it has faded out. */
type Voicing = {
  nodes: OscillatorNode[];
  gain: GainNode;
  chord: readonly number[];
};

export function createAmbience(): Ambience {
  let graph: Graph | null = null;
  let playing = false;
  let depth = 0;
  let disposed = false;

  let voicings: Voicing[] = [];
  let chordIndex = 0;
  let cycle = 0;
  let arpStep = 0;
  let arpCount = 0;
  let chordTimer: number | undefined;
  let arpTimer: number | undefined;
  let startedAt = 0;

  /**
   * iOS routes a bare AudioContext through the "ambient" session category,
   * which the hardware Ring/Silent switch mutes outright — the context reports
   * `running`, the graph is correct, and nothing is audible. Declaring
   * `playback` opts out of that. Safari 16.4+; a no-op everywhere else.
   */
  function claimAudioSession(): void {
    try {
      const session = (
        navigator as Navigator & { audioSession?: { type: string } }
      ).audioSession;
      if (session) session.type = "playback";
    } catch {
      /* Non-fatal: only the silent switch is affected. */
    }
  }

  /**
   * Older iOS keeps a context effectively muted until a buffer has actually
   * been played from inside the unlocking gesture. One silent frame is enough.
   */
  function unlock(context: AudioContext): void {
    try {
      const buffer = context.createBuffer(1, 1, context.sampleRate);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(0);
    } catch {
      /* Non-fatal. */
    }
  }

  function build(): Graph | null {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;

    claimAudioSession();

    const context = new Ctor();

    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);

    // A slow wander on the master, so even the sustain moves.
    const breath = context.createOscillator();
    breath.frequency.value = between(0.015, 0.03);
    const breathDepth = context.createGain();
    breathDepth.gain.value = 0.15;
    breath.connect(breathDepth);
    breathDepth.connect(master.gain);
    breath.start();

    const dry = context.createGain();
    const wet = context.createGain();
    dry.connect(master);
    wet.connect(master);

    const reverb = context.createConvolver();
    reverb.buffer = impulse(context);
    reverb.connect(wet);

    // Everything plays through one filter, and the filter is what depth moves.
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = CUTOFF_CLOSED;
    filter.Q.value = 0.7;
    filter.connect(dry);
    filter.connect(reverb);

    const arpBus = context.createGain();
    arpBus.gain.value = 0;
    arpBus.connect(filter);

    return { context, master, filter, dry, wet, reverb, breath, arpBus };
  }

  /** Build one chord, swell it in, and hand back its nodes so they can be let go. */
  function voice(
    chord: readonly number[],
    at: number,
    entry = false,
  ): Voicing | null {
    if (!graph) return null;
    const { context, filter } = graph;

    const gain = context.createGain();
    gain.gain.setValueAtTime(entry ? ENTRY_FROM : 0.0001, at);
    gain.connect(filter);

    const nodes: OscillatorNode[] = [];
    for (const note of chord) {
      const hz = semitone(note);
      for (const partial of PARTIALS) {
        const oscillator = context.createOscillator();
        oscillator.type = "sine";
        oscillator.frequency.value = hz * partial.ratio;
        // Two to five cents, so no two partials are exactly in phase.
        oscillator.detune.value = between(2, 5) * (Math.random() < 0.5 ? -1 : 1);

        const level = context.createGain();
        // The sub octave opens up as the reader descends.
        const lift = partial.ratio === 0.5 ? 1 + depth * 0.5 : 1;
        level.gain.value = (partial.gain * lift) / (chord.length * 2.4);

        // The top three partials drift, which is what stops it sounding like
        // a sampled loop.
        if (partial.ratio >= 4) {
          const drift = context.createOscillator();
          drift.frequency.value = between(0.02, 0.05);
          const drifted = context.createGain();
          drifted.gain.value = between(3, 7);
          drift.connect(drifted);
          drifted.connect(oscillator.detune);
          drift.start(at);
          nodes.push(drift);
        }

        oscillator.connect(level);
        level.connect(gain);
        oscillator.start(at);
        nodes.push(oscillator);
      }
    }

    const attack = entry ? ENTRY_ATTACK : between(ATTACK_MIN, ATTACK_MAX);
    gain.gain.exponentialRampToValueAtTime(1, at + attack);
    // Peak, then recede, so the next chord arrives into a gap.
    gain.gain.exponentialRampToValueAtTime(
      SUSTAIN_OF_PEAK,
      at + attack + HOLD_MIN * 0.5,
    );

    return { nodes, gain, chord };
  }

  /** Fade a voicing out and free every node it owns. */
  function release(voicing: Voicing, at: number, over: number) {
    voicing.gain.gain.cancelScheduledValues(at);
    voicing.gain.gain.setValueAtTime(
      Math.max(0.0001, voicing.gain.gain.value),
      at,
    );
    voicing.gain.gain.exponentialRampToValueAtTime(0.0001, at + over);
    for (const node of voicing.nodes) node.stop(at + over + 0.1);
    // Nothing accumulates: the nodes are stopped, and the browser drops them.
    window.setTimeout(
      () => {
        try {
          voicing.gain.disconnect();
        } catch {
          // Already gone.
        }
      },
      (over + 0.4) * 1000,
    );
  }

  function nextChord() {
    if (!graph || !playing) return;
    const { context, master } = graph;
    const now = context.currentTime;

    cycle += 1;
    // Every third or fourth cycle the room empties before the next chord, but
    // never while the reader is still working out whether it is on.
    const hush =
      cycle % HUSH_EVERY === 0 && now - startedAt > HUSH_NOT_BEFORE;
    const gap = hush ? between(HUSH_MIN, HUSH_MAX) : 0;

    if (hush) {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(HUSH_GAIN, now + 2.5);
      master.gain.exponentialRampToValueAtTime(MASTER, now + gap + 4);
    }

    const start = now + gap;
    const chord = CHORDS[chordIndex % CHORDS.length];
    chordIndex += 1;

    // Only the very first chord of a session opens fast.
    const added = voice(chord, start, cycle === 1);
    if (added) voicings.push(added);

    // The one before it fades across the new one, so two briefly overlap.
    const previous = voicings.length > 1 ? voicings[voicings.length - 2] : null;
    if (previous) release(previous, start, CROSSFADE);
    voicings = voicings.slice(-2);

    const hold = between(HOLD_MIN, HOLD_MAX) + gap;
    chordTimer = window.setTimeout(nextChord, hold * 1000);
  }

  function nextArpNote() {
    if (!graph || !playing) return;
    const { context, arpBus } = graph;
    const chord = voicings[voicings.length - 1]?.chord ?? CHORDS[0];

    arpCount += 1;
    // A dropped note, so it does not read as a loop.
    const skip = arpCount % ARP_SKIP_EVERY === 0;

    if (!skip) {
      const note = chord[arpStep % 3];
      // Two octaves above the pad.
      const hz = semitone(note) * 4;
      const now = context.currentTime;
      const decay = between(ARP_DECAY_MIN, ARP_DECAY_MAX);

      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(ARP_GAIN, now + 0.02);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      envelope.connect(arpBus);

      const made: OscillatorNode[] = [];
      for (const [ratio, level] of [
        [1, 1],
        [2, 0.35],
      ] as const) {
        const oscillator = context.createOscillator();
        oscillator.type = "sine";
        oscillator.frequency.value = hz * ratio;
        const gain = context.createGain();
        gain.gain.value = level;
        oscillator.connect(gain);
        gain.connect(envelope);
        oscillator.start(now);
        oscillator.stop(now + decay + 0.1);
        made.push(oscillator);
      }
      window.setTimeout(
        () => {
          try {
            envelope.disconnect();
          } catch {
            // Already gone.
          }
        },
        (decay + 0.4) * 1000,
      );
    }

    arpStep += 1;
    arpTimer = window.setTimeout(
      nextArpNote,
      between(ARP_INTERVAL_MIN, ARP_INTERVAL_MAX) * 1000,
    );
  }

  function applyDepth(immediate: boolean) {
    if (!graph) return;
    const { context, filter, dry, wet, arpBus } = graph;
    const now = context.currentTime;
    const d = clamp01(depth);

    const cutoff =
      CUTOFF_CLOSED * Math.pow(CUTOFF_OPEN / CUTOFF_CLOSED, d);
    const wetness = WET_FAR + (WET_NEAR - WET_FAR) * d;
    // The hero is pad only; the figure arrives as the reader descends.
    const arp = clamp01((d - ARP_FADE_FROM) / (ARP_FADE_TO - ARP_FADE_FROM));

    const set = (param: AudioParam, value: number) => {
      param.cancelScheduledValues(now);
      if (immediate) param.setValueAtTime(value, now);
      else param.setTargetAtTime(value, now, DEPTH_GLIDE);
    };

    set(filter.frequency, cutoff);
    set(wet.gain, wetness);
    set(dry.gain, 1 - wetness);
    set(arpBus.gain, arp);
  }

  return {
    get playing() {
      return playing;
    },

    async start() {
      if (disposed || playing) return;
      if (!graph) graph = build();
      if (!graph) return;

      // Both of these must be issued synchronously, inside the gesture that
      // called start(). Awaiting anything first hands the tick back to the
      // event loop and Safari stops treating this as user-activated.
      const resuming =
        graph.context.state === "suspended"
          ? graph.context.resume()
          : Promise.resolve();
      unlock(graph.context);
      await resuming;

      // Safari can settle on "interrupted" (a call, another app taking the
      // session). One more resume once the gesture has landed clears it.
      if (graph.context.state !== "running") {
        try {
          await graph.context.resume();
        } catch {
          /* Nothing more to try; the toggle stays available. */
        }
      }

      playing = true;

      applyDepth(true);
      const now = graph.context.currentTime;
      startedAt = now;
      graph.master.gain.cancelScheduledValues(now);
      // Part way up already, so there is sound in the room straight away
      // rather than a fade from nothing on top of a slow attack.
      graph.master.gain.setValueAtTime(MASTER * ENTRY_FROM, now);
      graph.master.gain.linearRampToValueAtTime(MASTER, now + FADE_IN);

      // Straight into the first chord, and the figure once depth allows it.
      chordIndex = 0;
      cycle = 0;
      nextChord();
      nextArpNote();
    },

    stop() {
      if (!graph || !playing) return;
      const { context, master } = graph;
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + FADE_OUT);
      playing = false;

      window.clearTimeout(chordTimer);
      window.clearTimeout(arpTimer);
      for (const voicing of voicings) release(voicing, now, FADE_OUT);
      voicings = [];

      const settled = context;
      window.setTimeout(() => {
        if (!playing && settled.state === "running") void settled.suspend();
      }, FADE_OUT * 1000 + 200);
    },

    setDepth(next: number) {
      const value = clamp01(next);
      if (Math.abs(value - depth) < 0.001) return;
      depth = value;
      if (playing) applyDepth(false);
    },

    tick() {
      if (!graph || !playing) return;
      const { context, filter } = graph;
      const now = context.currentTime;

      const ping = context.createOscillator();
      ping.type = "sine";
      ping.frequency.setValueAtTime(TICK_HZ, now);
      ping.frequency.exponentialRampToValueAtTime(TICK_HZ / 2, now + TICK_DECAY);

      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(TICK_GAIN, now + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + TICK_DECAY);

      ping.connect(envelope);
      // Bypass the filter so the tick cuts through at all scroll depths.
      envelope.connect(graph.master);
      ping.start(now);
      ping.stop(now + TICK_DECAY + 0.05);
    },

    dispose() {
      disposed = true;
      playing = false;
      window.clearTimeout(chordTimer);
      window.clearTimeout(arpTimer);
      if (!graph) return;
      const { context, breath } = graph;
      try {
        for (const voicing of voicings) {
          for (const node of voicing.nodes) node.stop();
        }
        breath.stop();
      } catch {
        // Already stopped; nothing to undo.
      }
      voicings = [];
      void context.close();
      graph = null;
    },
  };
}
