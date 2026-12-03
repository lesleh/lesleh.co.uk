// Generates the chiptune-in-swift post illustrations. Edit this, not the SVGs.
// Run from astro-frontend: node scripts/chiptune-in-swift-illustrations.mjs
import { ACCENT, BLUE, GOLD, INK, PINK, SHADE, SHADE_STRONG, SURFACE, svg, write } from "./illustration-kit.mjs";

// In this post, blue is the tune, gold is the chords, pink is the bass and strong shade is the drums.

const round = (n) => Math.round(n * 10) / 10;
const tri = (phase) => 4 * Math.abs((((phase % 1) + 1) % 1) - 0.5) - 1;
// A polyline through [x, y] points.
const line = (points, attrs = "") =>
  `<path ${attrs} d="M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}"/>`;

// 1. Mixing is adding the numbers together.
const STEP = 20;
const SAMPLES = 24;
const tune = Array.from({ length: SAMPLES }, (_, i) => (Math.floor(i / 3) % 2 ? -0.5 : 0.5));
const bass = Array.from({ length: SAMPLES }, (_, i) => 0.5 * tri(i / 16));
const mix = tune.map((v, i) => v + bass[i]);
// One sample is a stalk from the baseline with a dot on the end.
const samples = (values, y, scale, colour) => {
  const xs = values.map((_, i) => 160 + i * STEP);
  return `<path d="M150 ${y}H${xs.at(-1) + 10}" stroke-width="1.5" stroke-opacity=".5"/>
  <path d="${values.map((v, i) => `M${xs[i]} ${y}V${round(y - v * scale)}`).join("")}" stroke-width="2"/>
  <g fill="${colour}">${values.map((v, i) => `<circle cx="${xs[i]}" cy="${round(y - v * scale)}" r="5.5"/>`).join("")}</g>`;
};
const mixing = svg({
  w: 640,
  h: 400,
  label:
    "Sound as a list of numbers. A row of samples for the tune and a row for the bass are added together, sample by sample, to make the mix.",
  body: `
  ${samples(tune, 62, 60, BLUE)}
  ${samples(bass, 172, 60, PINK)}
  ${samples(mix, 316, 60, SURFACE)}
  <g fill="${INK}" stroke="none">
    <text x="20" y="69" font-size="22" font-weight="700">Tune</text>
    <text x="20" y="179" font-size="22" font-weight="700">Bass</text>
    <text x="20" y="323" font-size="22" font-weight="700">Mix</text>
    <text x="40" y="129" font-size="32" font-weight="700">+</text>
    <text x="40" y="250" font-size="32" font-weight="700">=</text>
  </g>`,
});

// 2. The wave shapes and the instrument that uses each. Each wave scrolls left, and each card plays its sound.
const WAVE_X = 36;
const WAVE_W = 192;
const AMP = 18;
const CYCLE = 48;
// The wave is drawn from one repeat before the card to one repeat after it, so it can scroll by a repeat.
const FROM = WAVE_X - 8 - CYCLE;
const TO = WAVE_X + WAVE_W + 8 + CYCLE;
const wave = (fn, cy, step = 1) => {
  const points = [];
  for (let x = FROM; x <= TO; x += step) points.push([x, cy - AMP * fn((x - WAVE_X) / CYCLE)]);
  return points;
};
// Square waves are drawn as steps, so their edges are straight up and down.
const squarePoints = (duty, cy) => {
  const points = [[FROM, cy + AMP]];
  for (let x = FROM; x < TO; x += CYCLE) {
    points.push([x, cy - AMP], [x + CYCLE * duty, cy - AMP], [x + CYCLE * duty, cy + AMP], [x + CYCLE, cy + AMP]);
  }
  return points;
};
// Noise repeats every card width, so it scrolls by that much instead of one cycle.
let seed = 7;
const noiseValues = Array.from({ length: WAVE_W / 4 }, () => {
  seed = (seed * 16807) % 2147483647;
  return (seed / 2147483647) * 2 - 1;
});
const noisePoints = (cy) => {
  const points = [];
  for (let x = WAVE_X - 8 - WAVE_W; x <= TO + WAVE_W; x += 4) {
    const i = (((x - WAVE_X) / 4) % noiseValues.length + noiseValues.length) % noiseValues.length;
    points.push([x, cy - AMP * noiseValues[i]]);
  }
  return points;
};
const shapes = [
  { id: "square", name: "Square", use: "the tune", colour: BLUE, points: (cy) => squarePoints(0.5, cy) },
  { id: "thin-square", name: "Thin square", use: "the chords", colour: GOLD, points: (cy) => squarePoints(0.25, cy) },
  { id: "triangle", name: "Triangle", use: "the bass", colour: PINK, points: (cy) => wave(tri, cy) },
  {
    id: "noise",
    name: "Noise",
    use: "the clap and hi-hat",
    colour: SHADE_STRONG,
    points: noisePoints,
    fine: true,
    repeat: WAVE_W,
  },
  {
    id: "sine",
    name: "Sine",
    use: "the kick drum",
    colour: SHADE_STRONG,
    points: (cy) => wave((p) => Math.sin(2 * Math.PI * p), cy),
  },
];
// Every wave moves at the same speed, in pixels a second.
const SPEED = 24;
const ROW = 86;
const waves = svg({
  w: 480,
  h: 16 + shapes.length * ROW,
  maxWidth: "34rem",
  label: `The wave shapes, each moving from right to left. ${shapes.map((s) => `${s.name}: ${s.use}.`).join(" ")}`,
  body: shapes
    .map((s, i) => {
      const y = 12 + i * ROW;
      const cy = y + 37;
      const repeat = s.repeat ?? CYCLE;
      return `<g data-play="${s.id}" aria-label="Play a bar of the ${s.name.toLowerCase()} wave, ${s.use}">
    <clipPath id="waves-clip-${i}"><rect x="${WAVE_X - 7}" y="${y + 10}" width="${WAVE_W + 14}" height="54" rx="5"/></clipPath>
    <rect x="16" y="${y}" width="448" height="74" rx="12" fill="${s.colour}"/>
    <rect x="${WAVE_X - 8}" y="${y + 9}" width="${WAVE_W + 16}" height="56" rx="6" fill="${SURFACE}"/>
    <g clip-path="url(#waves-clip-${i})">
      <g class="illo-scroll" style="--illo-scroll-distance:-${repeat}px;--illo-scroll-time:${repeat / SPEED}s">${line(s.points(cy), s.fine ? 'stroke-width="1.5"' : "")}</g>
    </g>
    <g fill="${INK}" stroke="none">
      <text x="250" y="${y + 33}" font-size="20" font-weight="700">${s.name}</text>
      <text x="250" y="${y + 58}" font-size="18">${s.use}</text>
    </g>
  </g>`;
    })
    .join("\n  "),
});

// 3. MIDI note numbers on a keyboard. Each key plays its note.
const KEY_W = 70;
const KEY_X = 40;
const KEY_Y = 90;
const whites = [
  ["C", 60],
  ["D", 62],
  ["E", 64],
  ["F", 65],
  ["G", 67],
  ["A", 69],
  ["B", 71],
  ["C", 72],
];
// Each black key sits over the line after this many white keys.
const blacks = [
  [1, 61, "C sharp"],
  [2, 63, "E flat"],
  [4, 66, "F sharp"],
  [5, 68, "G sharp"],
  [6, 70, "B flat"],
];
const hz = (n) => (440 * 2 ** ((n - 69) / 12)).toFixed(1);
const keyAttrs = (name, n) =>
  `data-play="note-${n}" aria-label="Play ${name}, note ${n}" data-caption="${name}, note ${n}: ${hz(n)} Hz"`;
const keyboard = svg({
  w: 640,
  h: 380,
  label:
    "An octave of piano keys from middle C, labelled with MIDI note numbers. The white keys are C 60, D 62, E 64, F 65, G 67, A 69, B 71 and C 72. The black keys are 61, 63, 66, 68 and 70. 60 is middle C, and 69 is the A at 440 Hz. 12 notes up is an octave, at double the frequency.",
  body: `
  ${whites
    .map(([name, n], i) => {
      const x = KEY_X + i * KEY_W;
      return `<g ${keyAttrs(name, n)}>
    <rect x="${x}" y="${KEY_Y}" width="${KEY_W}" height="200" rx="6" fill="${n === 69 ? SHADE : SURFACE}"/>
    <g fill="${INK}" stroke="none" text-anchor="middle">
      <text x="${x + KEY_W / 2}" y="${KEY_Y + 150}" font-size="20" font-weight="700">${name}</text>
      <text x="${x + KEY_W / 2}" y="${KEY_Y + 182}" font-size="20">${n}</text>
    </g>
  </g>`;
    })
    .join("\n  ")}
  ${blacks
    .map(
      ([after, n, name]) => `<g ${keyAttrs(name, n)}>
    <rect x="${KEY_X + after * KEY_W - 22}" y="${KEY_Y}" width="44" height="120" rx="5" fill="${SHADE_STRONG}"/>
    <text x="${KEY_X + after * KEY_W}" y="${KEY_Y + 104}" font-size="20" fill="${INK}" stroke="none" text-anchor="middle">${n}</text>
  </g>`,
    )
    .join("\n  ")}
  <path d="M75 52V82M425 52V82" stroke="${ACCENT}"/>
  <path d="M68 74l7 8 7-8M418 74l7 8 7-8" stroke="${ACCENT}"/>
  <path d="M75 304v14H565v-14" stroke-width="2"/>
  <g fill="${INK}" stroke="none" text-anchor="middle">
    <text x="320" y="352" font-size="20">12 notes up is an octave, at double the frequency</text>
  </g>
  <g fill="${ACCENT}" stroke="none" font-weight="700" font-size="20">
    <text x="40" y="40">middle C</text>
    <text x="425" y="40" text-anchor="middle">A at 440 Hz</text>
  </g>`,
});

// 4. Which part plays when, across the 20 seconds.
const T0 = 130;
const PER_SECOND = 24.5;
const tx = (seconds) => round(T0 + seconds * PER_SECOND);
const lanes = [
  ["Tune", BLUE, "tune"],
  ["Chords", GOLD, "chords"],
  ["Bass", PINK, "bass"],
  ["Drums", SHADE_STRONG, "drums"],
];
const LANE_Y = 52;
const LANE_GAP = 50;
const span = (from, to, y, fill) =>
  `<rect x="${tx(from)}" y="${y}" width="${round((to - from) * PER_SECOND)}" height="34" rx="6" fill="${fill}"/>`;
const timeline = svg({
  w: 640,
  h: 320,
  label:
    "The 20-second theme as four lanes: tune, chords, bass and drums. They all play from 0 to 13 seconds. At 13 seconds, the breakdown, the tune, bass and drums stop, the chords switch to a softer sound, and a noise sweep rises. At 14 seconds, the drop, everything comes back.",
  body: `
  ${lanes
    .map(([, colour, id], i) => {
      const y = LANE_Y + i * LANE_GAP;
      const spans =
        colour === GOLD
          ? `${span(0, 13, y, colour)}${span(13, 14, y, SURFACE)}${span(14, 20, y, colour)}`
          : `${span(0, 13, y, colour)}${span(14, 20, y, colour)}`;
      return `<g data-lane="${id}">${spans}</g>`;
    })
    .join("\n  ")}
  <path data-lane="transitions" d="M${tx(13)} ${LANE_Y + 3 * LANE_GAP + 34}L${tx(14)} ${LANE_Y + 3 * LANE_GAP}V${LANE_Y + 3 * LANE_GAP + 34}Z" fill="${SHADE}"/>
  <path d="M${tx(13)} 40V258M${tx(14)} 40V258" stroke="${ACCENT}" stroke-dasharray="2 7"/>
  <path d="M${T0} 28H${tx(20)}" stroke-width="1.5"/>
  <path d="${[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20].map((s) => `M${tx(s)} 23V33`).join("")}" stroke-width="1.5"/>
  <g fill="${INK}" stroke="none">
    ${lanes.map(([name], i) => `<text x="20" y="${LANE_Y + i * LANE_GAP + 24}" font-size="20" font-weight="700">${name}</text>`).join("\n    ")}
    <text x="${T0}" y="16" font-size="20" text-anchor="middle">0</text>
    <text x="${tx(10)}" y="16" font-size="20" text-anchor="middle">10</text>
    <text x="${tx(20)}" y="16" font-size="20" text-anchor="end">20 s</text>
  </g>
  <g fill="${ACCENT}" stroke="none" font-size="20" font-weight="700">
    <text x="${tx(13) - 8}" y="284" text-anchor="end">13 s</text>
    <text x="${tx(13) - 8}" y="308" text-anchor="end">breakdown</text>
    <text x="${tx(14) + 8}" y="284">14 s</text>
    <text x="${tx(14) + 8}" y="308">drop</text>
  </g>
  <path data-playhead data-x0="${T0}" data-per-second="${PER_SECOND}" d="M${T0} 40V258" stroke="${ACCENT}" stroke-width="3" visibility="hidden"/>`,
});

// 5. The 10 bars, with the turnaround leading back to the start.
const chords = [
  ["F", "I"],
  ["C", "V"],
  ["Dm", "vi"],
  ["Bb", "IV"],
  ["F", "I"],
  ["C", "V"],
  ["Dm", "vi"],
  ["Bb", "IV"],
  ["Gm", "ii"],
  ["C7", "V7"],
];
const TILE = 55;
const tileX = (i) => 16 + i * 61;
const tileMid = (i) => tileX(i) + TILE / 2;
const bracket = (from, to, y) => `M${tileX(from) + 4} ${y + 10}V${y}H${tileX(to) + TILE - 4}V${y + 10}`;
const loop = svg({
  w: 640,
  h: 270,
  label:
    "The 10 bars of the theme. Bars 1 to 4 play F, C, Dm and Bb (I, V, vi, IV), and bars 5 to 8 play them again. Bars 9 and 10 are the turnaround, Gm and C7 (ii, V7). An arrow runs from C7 back to the first F: C7 pulls back into F, and the loop starts again.",
  body: `
  <path d="${bracket(0, 3, 44)}${bracket(4, 7, 44)}${bracket(8, 9, 44)}" stroke-width="2"/>
  ${chords
    .map(
      (_, i) =>
        `<rect x="${tileX(i)}" y="66" width="${TILE}" height="76" rx="8" fill="${i < 8 ? GOLD : SURFACE}" transform="rotate(${[-1.5, 1, -0.5, 1.5][i % 4]} ${tileMid(i)} 104)"/>`,
    )
    .join("\n  ")}
  <path d="M${tileMid(9)} 152V188H${tileMid(0)}V160" stroke="${ACCENT}" stroke-width="3"/>
  <path d="M${tileMid(0) - 8} 168l8-9 8 9" stroke="${ACCENT}" stroke-width="3"/>
  <g fill="${INK}" stroke="none" text-anchor="middle">
    <text x="${(tileX(0) + tileX(3) + TILE) / 2}" y="34" font-size="20">4-bar pattern</text>
    <text x="${(tileX(4) + tileX(7) + TILE) / 2}" y="34" font-size="20">again</text>
    <text x="${(tileX(8) + tileX(9) + TILE) / 2}" y="34" font-size="20">turnaround</text>
    ${chords
      .map(
        ([name, numeral], i) => `<text x="${tileMid(i)}" y="102" font-size="22" font-weight="700">${name}</text>
    <text x="${tileMid(i)}" y="128" font-size="20">${numeral}</text>`,
      )
      .join("\n    ")}
  </g>
  <g fill="${ACCENT}" stroke="none" text-anchor="middle" font-size="20" font-weight="700">
    <text x="320" y="224">C7 pulls back into F,</text>
    <text x="320" y="250">and the loop starts again</text>
  </g>`,
});

// 6. A bass note that clicks, and the same note with short fades.
const NOTE_X = 110;
const NOTE_W = 440;
const PERIOD = 80;
const NOTE_AMP = 42;
const FADE = 22;
const note = (cy, faded) => {
  const points = [[40, cy]];
  if (!faded) points.push([NOTE_X, cy]);
  for (let x = 0; x <= NOTE_W; x += 2) {
    const envelope = faded ? Math.min(1, x / FADE, (NOTE_W - x) / FADE) : 1;
    points.push([NOTE_X + x, cy - NOTE_AMP * envelope * tri(x / PERIOD)]);
  }
  if (!faded) points.push([NOTE_X + NOTE_W, cy]);
  points.push([600, cy]);
  return points;
};
// A round play button, to show that a row can be pressed.
const badge = (cx, cy) =>
  `<circle cx="${cx}" cy="${cy}" r="14" fill="${SURFACE}" stroke-width="2"/><path d="M${cx - 4} ${cy - 7}v14l11-7z" fill="${INK}" stroke="none"/>`;
const clicks = svg({
  w: 640,
  h: 350,
  label:
    "Two bass notes drawn as triangle waves. In the first, the wave jumps straight from silence to its peak at the start, and from mid-wave back to silence at the end, and both jumps are marked as clicks. In the second, with 3 millisecond fades, the wave grows from silence and shrinks back to it, with no jumps.",
  body: `
  <g data-play="clicks-before" aria-label="Play the bass line before the fix, with clicks">
    <rect x="0" y="0" width="640" height="204" fill="none" stroke="none" pointer-events="all"/>
    ${line(note(120, false))}
    <g stroke="${ACCENT}" stroke-width="3">
      <circle cx="${NOTE_X}" cy="100" r="26"/>
      <circle cx="${NOTE_X + NOTE_W}" cy="140" r="26"/>
    </g>
    <text x="40" y="28" font-size="20" font-weight="700" fill="${INK}" stroke="none">Before</text>
    ${badge(136, 21)}
    <g fill="${ACCENT}" stroke="none" font-size="20" font-weight="700" text-anchor="middle">
      <text x="${NOTE_X}" y="62">click</text>
      <text x="${NOTE_X + NOTE_W}" y="192">click</text>
    </g>
  </g>
  <g data-play="clicks-after" aria-label="Play the bass line with 3 millisecond fades">
    <rect x="0" y="204" width="640" height="146" fill="none" stroke="none" pointer-events="all"/>
    ${line(note(285, true))}
    <text x="40" y="222" font-size="20" font-weight="700" fill="${INK}" stroke="none">With 3 ms fades</text>
    ${badge(222, 215)}
  </g>`,
});

// 7. One note, the same square wave, with 4 decay rates. Each row plays that note at its rate.
const rates = [
  { rate: 2, note: "rings on" },
  { rate: 5, note: "the tune" },
  { rate: 20, note: "a pluck" },
  { rate: 80, note: "a tick" },
];
const DECAY_X = 200;
const DECAY_W = 420;
const DECAY_ROW = 76;
const DECAY_AMP = 28;
// 24 cycles a second, few enough to see each one.
const DECAY_CYCLE = DECAY_W / 24;
const decayRow = ({ rate, note }, i) => {
  const top = 12 + i * DECAY_ROW;
  const mid = top + 36;
  const env = (x) => DECAY_AMP * Math.exp((-x / DECAY_W) * rate);
  // The square wave as steps, each half-cycle at the envelope's height where it starts.
  const wave = [[DECAY_X, mid]];
  for (let x = 0, sign = 1; x < DECAY_W; x += DECAY_CYCLE / 2, sign = -sign) {
    const h = sign * env(x);
    wave.push([DECAY_X + x, mid - h], [DECAY_X + Math.min(x + DECAY_CYCLE / 2, DECAY_W), mid - h]);
  }
  wave.push([DECAY_X + DECAY_W, mid]);
  const outline = (sign) => {
    const points = [];
    for (let x = 0; x <= DECAY_W; x += 2) points.push([DECAY_X + x, mid - sign * env(x)]);
    return points;
  };
  const shape = [...outline(1), ...outline(-1).reverse()];
  return `<g data-play="rate-${rate}" aria-label="Play the note at rate ${rate}, ${note}">
    <rect x="0" y="${top}" width="640" height="${DECAY_ROW}" fill="none" stroke="none" pointer-events="all"/>
    ${line(shape, `fill="${BLUE}" stroke="none"`)}
    <path d="M${DECAY_X} ${mid}H${DECAY_X + DECAY_W}" stroke-width="1" stroke-opacity=".4"/>
    ${line(wave, 'stroke-width="1.5"')}
    ${line(outline(1), `stroke="${ACCENT}" stroke-width="2"`)}
    ${line(outline(-1), `stroke="${ACCENT}" stroke-width="2"`)}
    <g fill="${INK}" stroke="none">
      <text x="20" y="${mid - 4}" font-size="20" font-weight="700">rate ${rate}</text>
      <text x="20" y="${mid + 22}" font-size="20">${note}</text>
    </g>
    ${badge(160, mid)}
  </g>`;
};
const AXIS_Y = 12 + rates.length * DECAY_ROW + 4;
const envelopes = svg({
  w: 640,
  h: AXIS_Y + 34,
  label: `The same note, a square wave, faded at 4 different rates over its first second, from 0 to 1 s. ${rates.map((r) => `rate ${r.rate}: ${r.note}.`).join(" ")} The higher the rate, the sooner the wave shrinks to nothing.`,
  body: `
  ${rates.map(decayRow).join("\n  ")}
  <path d="M${DECAY_X} ${AXIS_Y}H${DECAY_X + DECAY_W}M${DECAY_X} ${AXIS_Y - 5}v10M${DECAY_X + DECAY_W / 2} ${AXIS_Y - 5}v10M${DECAY_X + DECAY_W} ${AXIS_Y - 5}v10" stroke-width="1.5"/>
  <g fill="${INK}" stroke="none" font-size="20">
    <text x="${DECAY_X}" y="${AXIS_Y + 30}" text-anchor="middle">0</text>
    <text x="${DECAY_X + DECAY_W / 2}" y="${AXIS_Y + 30}" text-anchor="middle">0.5 s</text>
    <text x="${DECAY_X + DECAY_W}" y="${AXIS_Y + 30}" text-anchor="end">1 s</text>
  </g>`,
});

write(new URL("../src/content/blog/2026/12/chiptune-in-swift", import.meta.url), {
  "envelopes.svg": envelopes,
  "mixing.svg": mixing,
  "waves.svg": waves,
  "keyboard.svg": keyboard,
  "timeline.svg": timeline,
  "loop.svg": loop,
  "clicks.svg": clicks,
});
