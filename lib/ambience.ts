/**
 * The ambient bed.
 *
 * Procedural: no audio files, no library, nothing fetched. A low drone of
 * detuned oscillators and a bed of filtered noise, both behind one low-pass
 * that opens as the reader descends the page. It is the site's palette in
 * sound: two elements, one parameter moving.
 *
 * Nothing here touches the Web Audio API until `start()` is called, and
 * `start()` is only ever called from a real user gesture. Constructing an
 * `AudioContext` at module scope is how a site ends up making noise at
 * someone uninvited, so this module does not have one until it is asked.
 */

/* -------------------------------------------------------------------------- */
/* The piece                                                                  */
/* -------------------------------------------------------------------------- */

/** A1, E2, A2, B2: a root, its fifth, its octave, and one colour tone. */
const VOICES = [
  { hz: 55, gain: 0.5, detune: -4 },
  { hz: 82.41, gain: 0.34, detune: 3 },
  { hz: 110, gain: 0.26, detune: -2 },
  { hz: 123.47, gain: 0.12, detune: 5 },
];

/** How far the low-pass travels between the top of the page and the bottom. */
const CUTOFF_CLOSED = 180;
const CUTOFF_OPEN = 2600;

/** Quiet. This sits under a page, it does not perform. */
const MASTER = 0.11;

const FADE_IN = 1.6;
const FADE_OUT = 0.6;

/** How long the filter takes to follow the reader. Slow, so it never chases. */
const DEPTH_GLIDE = 0.45;

/** The tick played when the ring settles on a new card. */
const TICK_HZ = 1320;
const TICK_GAIN = 0.05;
const TICK_DECAY = 0.22;

/* -------------------------------------------------------------------------- */
/* Noise                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Four seconds of pink-ish noise, looped.
 *
 * White noise reads as hiss; rolling off the top gives air instead. This is
 * the cheap Voss-McCartney approximation rather than a filter bank, which is
 * more than enough under a drone at this level.
 */
function makeNoise(context: AudioContext): AudioBuffer {
  const length = context.sampleRate * 4;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57555 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.06;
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
  /** 0 at the top of the page, 1 at the bottom. Opens the low-pass. */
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
  voices: OscillatorNode[];
  noise: AudioBufferSourceNode;
  swell: OscillatorNode;
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function createAmbience(): Ambience {
  let graph: Graph | null = null;
  let playing = false;
  let depth = 0;
  let disposed = false;

  function build(): Graph | null {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;

    const context = new Ctor();

    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);

    // The one moving parameter: everything plays through this.
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = CUTOFF_CLOSED;
    filter.Q.value = 0.7;
    filter.connect(master);

    // A very slow amplitude swell, so the bed breathes rather than sits.
    const swell = context.createOscillator();
    swell.frequency.value = 0.05;
    const swellDepth = context.createGain();
    swellDepth.gain.value = 0.18;
    swell.connect(swellDepth);

    const voices = VOICES.map((voice) => {
      const oscillator = context.createOscillator();
      oscillator.type = "triangle";
      oscillator.frequency.value = voice.hz;
      oscillator.detune.value = voice.detune;

      const level = context.createGain();
      level.gain.value = voice.gain;
      swellDepth.connect(level.gain);

      oscillator.connect(level);
      level.connect(filter);
      return oscillator;
    });

    const noise = context.createBufferSource();
    noise.buffer = makeNoise(context);
    noise.loop = true;
    const noiseLevel = context.createGain();
    noiseLevel.gain.value = 0.55;
    noise.connect(noiseLevel);
    noiseLevel.connect(filter);

    for (const oscillator of voices) oscillator.start();
    swell.start();
    noise.start();

    return { context, master, filter, voices, noise, swell };
  }

  function applyDepth(immediate: boolean) {
    if (!graph) return;
    const { context, filter } = graph;
    // Exponential, because pitch and cutoff are heard logarithmically.
    const target =
      CUTOFF_CLOSED * Math.pow(CUTOFF_OPEN / CUTOFF_CLOSED, clamp01(depth));
    const now = context.currentTime;
    filter.frequency.cancelScheduledValues(now);
    if (immediate) {
      filter.frequency.setValueAtTime(target, now);
    } else {
      filter.frequency.setTargetAtTime(target, now, DEPTH_GLIDE);
    }
  }

  return {
    get playing() {
      return playing;
    },

    async start() {
      if (disposed || playing) return;
      if (!graph) graph = build();
      if (!graph) return;

      // Safari and Chrome both hand back a suspended context outside a
      // gesture; this is inside one, so it resumes.
      if (graph.context.state === "suspended") await graph.context.resume();

      applyDepth(true);
      const now = graph.context.currentTime;
      graph.master.gain.cancelScheduledValues(now);
      graph.master.gain.setValueAtTime(graph.master.gain.value, now);
      graph.master.gain.linearRampToValueAtTime(MASTER, now + FADE_IN);
      playing = true;
    },

    stop() {
      if (!graph || !playing) return;
      const { context, master } = graph;
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + FADE_OUT);
      playing = false;
      // Suspend once the fade has actually finished, not before it.
      const settled = context;
      window.setTimeout(() => {
        if (!playing && settled.state === "running") void settled.suspend();
      }, FADE_OUT * 1000 + 60);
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
      envelope.gain.setValueAtTime(0, now);
      envelope.gain.linearRampToValueAtTime(TICK_GAIN, now + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + TICK_DECAY);

      ping.connect(envelope);
      // Through the same filter, so it belongs to the room.
      envelope.connect(filter);
      ping.start(now);
      ping.stop(now + TICK_DECAY + 0.05);
    },

    dispose() {
      disposed = true;
      playing = false;
      if (!graph) return;
      const { context, voices, noise, swell } = graph;
      try {
        for (const oscillator of voices) oscillator.stop();
        swell.stop();
        noise.stop();
      } catch {
        // Already stopped; nothing to undo.
      }
      void context.close();
      graph = null;
    },
  };
}
