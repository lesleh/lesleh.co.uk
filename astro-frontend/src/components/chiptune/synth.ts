// The chiptune post's sounds, worked out sample by sample in the browser.
// A port of tools/video/sound/main.swift in the Kitty repo.

type Sound = (seconds: number) => number;

let context: AudioContext | undefined;

// Browsers only allow audio after a press, so the context is made on the first one.
export const audio = () => {
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
};

export const midi = (note: number) => 440 * 2 ** ((note - 69) / 12);
const fraction = (phase: number) => phase - Math.floor(phase);
const square = (phase: number, duty = 0.5) => (fraction(phase) < duty ? 1 : -1);
const triangle = (phase: number) => 4 * Math.abs(fraction(phase) - 0.5) - 1;

// Repeatable noise, so every clap is the same clap.
const noise = (seed: number) => {
  let state = seed;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 31 - 1;
  };
};

// Noise minus the sample before it, which cuts the low end, as the clap and hi-hat do.
const thinNoise = (seed: number) => {
  const next = noise(seed);
  let last = 0;
  return () => {
    const n = next();
    const out = n - last;
    last = n;
    return out;
  };
};

// A sine whose pitch glides from one frequency to another.
const glide = (from: number, to: number, over: number, rate: number): Sound => {
  let phase = 0;
  return (u) => {
    phase += (from + (to - from) * Math.min(1, u / over)) / rate;
    return Math.sin(2 * Math.PI * phase);
  };
};

export class Track {
  readonly samples: Float32Array;

  constructor(
    readonly rate: number,
    seconds: number,
  ) {
    this.samples = new Float32Array(Math.ceil(rate * seconds));
  }

  // Adds a sound starting at `at`. With `fades`, the last 3 ms fade out so a cut-off note does not click.
  add(at: number, length: number, gain: number, sound: Sound, fades = true) {
    const start = Math.round(at * this.rate);
    const count = Math.round(length * this.rate);
    const fade = Math.round(0.003 * this.rate);
    for (let i = 0; i < count && start + i < this.samples.length; i++) {
      const tail = fades ? Math.min(1, (count - i) / fade) : 1;
      this.samples[start + i] = (this.samples[start + i] ?? 0) + sound(i / this.rate) * gain * tail;
    }
  }

  play(onEnd?: () => void) {
    const ctx = audio();
    const buffer = ctx.createBuffer(1, this.samples.length, this.rate);
    buffer.copyToChannel(this.samples.map(Math.tanh), 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    if (onEnd) source.addEventListener("ended", onEnd);
    source.start();
    return source;
  }
}

// One bar of each sound, as the theme plays it in bar 1.
const BAR = 2;
const F_MAJOR = [65, 69, 72];
const ARPEGGIO = [0, 1, 2, 3, 4, 5, 4, 3];
const TUNE = [72, null, 69, null, 72, 74, 72, null];

const tune = (t: Track) =>
  TUNE.forEach((note, step) => {
    if (note === null) return;
    const f = midi(note + 12);
    t.add(step * 0.25, 0.24, 0.3, (u) => square(u * f) * Math.min(1, u * 200) * Math.exp(-u * 5));
  });

const chords = (t: Track) => {
  const tones = [...F_MAJOR, ...F_MAJOR.map((n) => n + 12)];
  for (let s = 0; s < 16; s++) {
    const f = midi((tones[ARPEGGIO[s % 8] ?? 0] ?? 0) + 12);
    t.add(s * 0.125, 0.12, 0.25, (u) => square(u * f, 0.25) * Math.exp(-u * 18));
  }
};

const bass = (t: Track, fades = true) => {
  for (let step = 0; step < 8; step++) {
    const f = midi(53 + (step % 2) * 12);
    // Without fades the triangle starts at its peak and stops mid-wave, which is what clicked.
    const fadeIn = (u: number) => (fades ? Math.min(1, u * 333) : 1);
    t.add(step * 0.25, 0.24, 0.6, (u) => triangle(u * f) * fadeIn(u) * Math.exp(-u * 6), fades);
  }
};

const claps = (t: Track) => {
  for (let beat = 0; beat < 4; beat++) {
    if (beat % 2) {
      const clap = thinNoise(0x1f83d9ab);
      t.add(beat * 0.5, 0.18, 0.35, (u) => clap() * Math.exp(-u * 22));
    }
    const hat = thinNoise(0x5be0cd19);
    t.add(beat * 0.5 + 0.25, 0.05, 0.15, (u) => hat() * Math.exp(-u * 90));
  }
};

const kicks = (t: Track) => {
  for (let beat = 0; beat < 4; beat++) {
    const kick = glide(160, 45, 0.08, t.rate);
    t.add(beat * 0.5, 0.2, 0.9, (u) => kick(u) * Math.exp(-u * 16));
  }
};

const bar = (draw: (t: Track) => void) => () => {
  const t = new Track(audio().sampleRate, BAR);
  draw(t);
  return t;
};

const key = (note: number) => () => {
  const t = new Track(audio().sampleRate, 0.6);
  const f = midi(note);
  t.add(0, 0.6, 0.3, (u) => square(u * f) * Math.min(1, u * 200) * Math.exp(-u * 5));
  return t;
};

// How long a note with this decay rate lasts before it falls to 1% of full volume, capped at 2 seconds.
export const ringTime = (rate: number) => Math.min(2, Math.log(100) / rate);

// One note of a sound, shaped by exp(-time * rate) and left to ring out.
const decaying = (rate: number, gain: number, wave: (sampleRate: number) => Sound) => () => {
  const length = ringTime(rate);
  const t = new Track(audio().sampleRate, length);
  const sound = wave(t.rate);
  t.add(0, length, gain, (u) => sound(u) * Math.min(1, u * 333) * Math.exp(-u * rate));
  return t;
};

const noiseFrom = (seed: number) => () => {
  const next = thinNoise(seed);
  return () => next();
};

// A middle-C square wave with any decay rate, for trying rates out.
export const decay = (rate: number) => decaying(rate, 0.3, () => (u) => square(u * midi(72)))();

// Each sound a drawing can play, by the name in its data-play attribute.
export const sounds: Record<string, () => Track> = {
  "decay-crash": decaying(3, 0.4, noiseFrom(0x3c6ef372)),
  "decay-tune": decaying(5, 0.3, () => (u) => square(u * midi(84))),
  "decay-bass": decaying(6, 0.6, () => (u) => triangle(u * midi(53))),
  "decay-kick": decaying(16, 0.9, (sampleRate) => glide(160, 45, 0.08, sampleRate)),
  "decay-chords": decaying(18, 0.25, () => (u) => square(u * midi(77), 0.25)),
  "decay-hat": decaying(90, 0.3, noiseFrom(0x5be0cd19)),
  square: bar(tune),
  "thin-square": bar(chords),
  triangle: bar(bass),
  noise: bar(claps),
  sine: bar(kicks),
  "clicks-before": bar((t) => bass(t, false)),
  "clicks-after": bar(bass),
  ...Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`note-${60 + i}`, key(60 + i)])),
};
