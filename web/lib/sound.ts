// Small sounds of wood and paper, made by the browser, so there are no sound files to load. They are meant to
// be felt more than heard: keep new ones at or below these levels. A phone's speaker gives almost
// nothing below about 500 Hz, so every knock also has a higher part that a phone can play.

import { settings } from "./settings";

type Knock = { at: number; from: number; to: number; length: number; level: number };

const SOUNDS = {
  /** Two soft knocks, the second a little higher. */
  follow: [
    { at: 0, from: 230, to: 130, length: 0.11, level: 0.18 },
    { at: 0.075, from: 345, to: 196, length: 0.16, level: 0.14 },
  ],
  /** One low knock. */
  unfollow: [{ at: 0, from: 170, to: 95, length: 0.13, level: 0.12 }],
  /** A rubber stamp coming down on paper. */
  stamp: [
    { at: 0, from: 185, to: 80, length: 0.15, level: 0.18 },
    { at: 0.012, from: 520, to: 240, length: 0.06, level: 0.07 },
  ],
  /** The passport: its cover and its pages turning, either way. All paper, so it is in PAPER. */
  page: [],
  /** A sheet of a pad going over the top, or coming back down. Paper too. */
  flip: [],
  /** A faint tick for moving between pages, topics and places. */
  tick: [{ at: 0, from: 620, to: 430, length: 0.05, level: 0.06 }],
  /** Coming closer with a pinch: a soft swell upwards that lands on felt. */
  closer: [
    { at: 0, from: 250, to: 470, length: 0.17, level: 0.095 },
    { at: 0.11, from: 420, to: 290, length: 0.15, level: 0.09 },
  ],
  /** Going back out: the same, downwards. */
  away: [
    { at: 0, from: 470, to: 250, length: 0.17, level: 0.095 },
    { at: 0.11, from: 300, to: 190, length: 0.17, level: 0.09 },
  ],
  /** The jar by the tree: two fingertips on its glass, and the letters shifting inside. */
  jar: [],
  /** Its lid coming loose under a mouse: one small, muffled thud, hardly there. */
  lidLoose: [{ at: 0.05, from: 165, to: 82, length: 0.12, level: 0.055 }],
  /** A letter leaves the jar and opens: a cork, the flap coming unstuck, the page sliding out. */
  letterOut: [],
  letterIn: [],
  /** The jar's lid: wood, the air inside, and four small bells. */
  lidUp: [],
  lidDown: [],
  /** A new letter falls in. */
  letterNew: [],
  /** The living pictures: small waves, a bee, a toy train, a shaken globe and a cat. */
  waves: [],
  buzz: [],
  chuff: [],
  shake: [],
  mew: [],
  /** The other living pictures. Each sound suits several of them. */
  thump: [
    { at: 0, from: 105, to: 62, length: 0.16, level: 0.075 },
    { at: 0.2, from: 92, to: 56, length: 0.16, level: 0.05 },
    { at: 0.87, from: 105, to: 62, length: 0.16, level: 0.07 },
    { at: 1.07, from: 92, to: 56, length: 0.16, level: 0.045 },
    { at: 1.74, from: 105, to: 62, length: 0.16, level: 0.06 },
    { at: 1.94, from: 92, to: 56, length: 0.16, level: 0.04 },
  ],
  bell: [],
  bells: [],
  chime: [],
  chirp: [],
  wings: [],
  hop: [
    { at: 0.12, from: 190, to: 120, length: 0.09, level: 0.05 },
    { at: 0.58, from: 165, to: 92, length: 0.13, level: 0.07 },
    { at: 1.2, from: 155, to: 90, length: 0.11, level: 0.04 },
  ],
  munch: [
    { at: 0.6, from: 260, to: 190, length: 0.05, level: 0.035 },
    { at: 0.86, from: 240, to: 180, length: 0.05, level: 0.03 },
    { at: 1.2, from: 260, to: 190, length: 0.05, level: 0.035 },
    { at: 1.46, from: 240, to: 180, length: 0.05, level: 0.028 },
    { at: 1.8, from: 250, to: 180, length: 0.05, level: 0.026 },
  ],
  hum: [],
  spout: [],
  toot: [],
  bubbles: [],
  hooves: [
    { at: 0.1, from: 300, to: 190, length: 0.07, level: 0.06 },
    { at: 0.28, from: 250, to: 160, length: 0.07, level: 0.05 },
    { at: 0.9, from: 300, to: 190, length: 0.07, level: 0.055 },
    { at: 1.08, from: 250, to: 160, length: 0.07, level: 0.045 },
  ],
  breeze: [],
  drops: [],
  twinkle: [],
  beep: [],
  rise: [],
  sweep: [],
  whoosh: [],
  whirr: [],
  creak: [],
  roll: [],
  stir: [],
  pat: [
    { at: 0.35, from: 170, to: 105, length: 0.1, level: 0.06 },
    { at: 1.05, from: 170, to: 105, length: 0.1, level: 0.055 },
    { at: 1.75, from: 165, to: 100, length: 0.1, level: 0.045 },
  ],
  door: [
    { at: 0.02, from: 210, to: 150, length: 0.08, level: 0.05 },
    { at: 2.65, from: 170, to: 95, length: 0.13, level: 0.06 },
  ],
  ticks: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ at: 0.1 + i * 0.3, from: 420 - (i % 2) * 40, to: 320, length: 0.04, level: 0.035 })),
  scrub: [],
  coin: [
    { at: 0.98, from: 210, to: 130, length: 0.1, level: 0.06 },
  ],
  strum: [],
  drum: [
    { at: 0, from: 150, to: 85, length: 0.2, level: 0.085 },
    { at: 0.2, from: 200, to: 120, length: 0.16, level: 0.065 },
    { at: 0.4, from: 118, to: 66, length: 0.24, level: 0.09 },
    { at: 0.8, from: 150, to: 85, length: 0.2, level: 0.075 },
    { at: 1, from: 200, to: 120, length: 0.16, level: 0.055 },
    { at: 1.2, from: 118, to: 66, length: 0.24, level: 0.08 },
    { at: 1.4, from: 118, to: 66, length: 0.24, level: 0.06 },
  ],
  charge: [],
  /** An acorn drops: it lands, and hops twice. */
  acorn: [
    { at: 0.46, from: 430, to: 250, length: 0.1, level: 0.15 },
    { at: 0.76, from: 470, to: 290, length: 0.08, level: 0.08 },
    { at: 0.94, from: 500, to: 320, length: 0.07, level: 0.045 },
  ],
} satisfies Record<string, Knock[]>;
export type Sound = keyof typeof SOUNDS;
export const SOUND_NAMES = Object.keys(SOUNDS) as Sound[];

/** A sheet of paper brushing past: soft noise around a pitch that slides, loudest at `peak` of its
 * length. No clicks, crackles or high hiss, which grate when many pages are turned. */
type Brush = { at: number; from: number; to: number; length: number; peak: number; level: number; flutter?: number };

/** Timed to the turn of a page in the book, which takes 0.46 seconds, and of a pad's sheet, 0.5. */
const PAPER: Partial<Record<Sound, Brush[]>> = {
  page: [{ at: 0, from: 1250, to: 750, length: 0.44, peak: 0.42, level: 0.075 }],
  flip: [
    { at: 0, from: 640, to: 1350, length: 0.3, peak: 0.65, level: 0.07, flutter: 0.35 },
    { at: 0.24, from: 1150, to: 560, length: 0.26, peak: 0.3, level: 0.085 },
  ],
  jar: [{ at: 0.2, from: 780, to: 1150, length: 0.42, peak: 0.4, level: 0.07 }],
  letterOut: [
    { at: 0.12, from: 600, to: 950, length: 0.5, peak: 0.5, level: 0.04 },
    { at: 0.72, from: 620, to: 1500, length: 0.36, peak: 0.7, level: 0.12, flutter: 0.55 },
    { at: 1.08, from: 1350, to: 720, length: 0.62, peak: 0.4, level: 0.1 },
    { at: 1.74, from: 760, to: 1000, length: 0.32, peak: 0.4, level: 0.045 },
  ],
  letterIn: [
    { at: 0.1, from: 760, to: 1300, length: 0.5, peak: 0.6, level: 0.085 },
    { at: 0.62, from: 1200, to: 620, length: 0.28, peak: 0.6, level: 0.085 },
  ],
  letterNew: [{ at: 0.26, from: 1100, to: 700, length: 0.34, peak: 0.4, level: 0.06 }],
  waves: [
    { at: 0.1, from: 420, to: 900, length: 1.5, peak: 0.6, level: 0.06 },
    { at: 1.7, from: 480, to: 1000, length: 1.7, peak: 0.55, level: 0.075 },
  ],
  chuff: [0, 0.42, 0.78, 1.08, 1.34].map((at, i) => ({ at, from: 900, to: 480, length: 0.24, peak: 0.25, level: 0.08 - i * 0.012 })),
  shake: [0, 0.16, 0.32, 0.48].map((at, i) => ({ at, from: 1100 + (i % 2) * 400, to: 900, length: 0.16, peak: 0.45, level: 0.055 })),
  // The other living pictures.
  wings: [0, 0.42, 0.84, 1.3, 1.8].map((at, i) => ({ at, from: 520, to: 820, length: 0.36, peak: 0.45, level: 0.05 - i * 0.006 })),
  spout: [{ at: 1.75, from: 500, to: 1150, length: 1.1, peak: 0.3, level: 0.06 }],
  breeze: [
    { at: 0.05, from: 380, to: 760, length: 1.7, peak: 0.55, level: 0.05 },
    { at: 1.3, from: 640, to: 340, length: 1.6, peak: 0.4, level: 0.04 },
  ],
  sweep: [0.2, 0.95, 1.7].map((at, i) => ({ at, from: i % 2 ? 900 : 620, to: i % 2 ? 620 : 900, length: 0.66, peak: 0.5, level: 0.045 })),
  scrub: [0.75, 1.12, 1.49, 1.86, 2.23].map((at, i) => ({ at, from: i % 2 ? 980 : 720, to: i % 2 ? 720 : 980, length: 0.32, peak: 0.5, level: 0.04 })),
  stir: [0.1, 1.05, 2].map((at) => ({ at, from: 420, to: 700, length: 0.95, peak: 0.5, level: 0.04 })),
  whoosh: [
    { at: 0.3, from: 260, to: 620, length: 1.9, peak: 0.7, level: 0.07 },
    { at: 2.4, from: 560, to: 240, length: 1.9, peak: 0.35, level: 0.055 },
  ],
  whirr: [{ at: 0.05, from: 300, to: 420, length: 3.6, peak: 0.5, level: 0.055, flutter: 0.5 }],
  roll: [
    { at: 0.05, from: 260, to: 520, length: 1.9, peak: 0.6, level: 0.055 },
    { at: 2, from: 500, to: 250, length: 2, peak: 0.35, level: 0.05 },
  ],
  drops: [{ at: 0.3, from: 700, to: 1000, length: 2.3, peak: 0.4, level: 0.035 }],
  door: [{ at: 0.1, from: 420, to: 640, length: 0.8, peak: 0.5, level: 0.025 }],
};

/** A pure note, for glass and small bells. `rise` is how many seconds it takes to sound. */
type Tone = { at: number; from: number; to: number; length: number; level: number; rise: number };
const CORK: Tone = { at: 0.03, from: 210, to: 430, length: 0.13, level: 0.07, rise: 0.012 };
const bell = (at: number, pitch: number, length: number, level: number): Tone => ({ at, from: pitch, to: pitch, length, level, rise: 0.012 });
/** The same, but it comes in slowly, without a knock. */
const soft = (at: number, pitch: number, length: number, level: number): Tone => ({ at, from: pitch, to: pitch, length, level, rise: 0.03 });
/** A fingertip on thick glass: the ring, its thinner overtone, and the finger itself. */
const tap = (at: number, pitch: number, level: number): Tone[] => [
  { at, from: pitch, to: pitch * 0.994, length: 0.42, level, rise: 0.005 },
  { at, from: pitch * 2.42, to: pitch * 2.41, length: 0.16, level: level * 0.22, rise: 0.004 },
  { at, from: 260, to: 150, length: 0.08, level, rise: 0.005 },
];
const TONES: Partial<Record<Sound, Tone[]>> = {
  jar: [...tap(0, 622, 0.05), ...tap(0.14, 740, 0.04)],
  letterOut: [CORK],
  letterNew: [CORK],
  buzz: [0, 1, 2, 3].map((i) => ({ at: i * 0.5, from: 208 + (i % 2) * 26, to: 234 - (i % 2) * 26, length: 0.62, level: 0.03, rise: 0.2 })),
  mew: [
    { at: 0.12, from: 430, to: 690, length: 0.2, level: 0.028, rise: 0.05 },
    { at: 0.27, from: 690, to: 520, length: 0.26, level: 0.024, rise: 0.05 },
  ],
  shake: [bell(0.1, 1568, 0.5, 0.008), bell(0.36, 1976, 0.6, 0.007), bell(0.6, 1760, 0.8, 0.007)],
  // The other living pictures. All of them are low, short of any ringing, and quieter than the bee.
  bell: [soft(0.1, 523, 0.9, 0.016), soft(0.7, 523, 0.9, 0.011), soft(1.3, 523, 0.9, 0.007)],
  bells: [0.1, 0.45, 0.8, 1.15].map((at, i) => soft(at, i % 2 ? 587 : 698, 0.7, 0.014 - i * 0.002)),
  chime: [523, 659, 784].map((pitch, i) => soft(0.12 + i * 0.32, pitch, 1.1, 0.012)),
  twinkle: [587, 784, 659].map((pitch, i) => soft(0.2 + i * 0.5, pitch, 1.3, 0.009)),
  strum: [196, 247, 294, 392].map((pitch, i) => ({ at: 0.05 + i * 0.07, from: pitch, to: pitch, length: 1.6, level: 0.022, rise: 0.01 })),
  chirp: [0.3, 0.55, 1.45].map((at, i) => ({ at, from: 700, to: 880 - i * 30, length: 0.16, level: 0.012, rise: 0.04 })),
  hum: [
    { at: 0.15, from: 233, to: 277, length: 0.5, level: 0.024, rise: 0.12 },
    { at: 0.62, from: 277, to: 220, length: 0.7, level: 0.02, rise: 0.12 },
  ],
  toot: [
    { at: 0.1, from: 220, to: 262, length: 0.55, level: 0.024, rise: 0.1 },
    { at: 0.8, from: 294, to: 330, length: 0.5, level: 0.016, rise: 0.1 },
  ],
  bubbles: [0.1, 0.42, 0.66, 1.1, 1.5, 1.74].map((at, i) => ({ at, from: 260 + (i % 3) * 60, to: 430 + (i % 3) * 70, length: 0.13, level: 0.02, rise: 0.03 })),
  drops: [0.6, 1.05, 1.4, 1.9].map((at, i) => ({ at, from: 340 + (i % 2) * 70, to: 520 + (i % 2) * 70, length: 0.1, level: 0.014, rise: 0.025 })),
  beep: [soft(0.15, 440, 0.32, 0.016), soft(0.5, 587, 0.4, 0.013)],
  rise: [{ at: 0.35, from: 175, to: 392, length: 1.5, level: 0.018, rise: 0.6 }],
  charge: [262, 330, 392, 523].map((pitch, i) => soft(0.65 + i * 0.32, pitch, 0.5, 0.014)),
  creak: [0.1, 1, 1.9].map((at, i) => ({ at, from: i % 2 ? 175 : 147, to: i % 2 ? 147 : 175, length: 0.8, level: 0.018, rise: 0.3 })),
  coin: [soft(0.8, 659, 0.6, 0.014), soft(0.9, 784, 0.7, 0.011)],
  acorn: [bell(1.15, 784, 0.6, 0.014), bell(1.27, 1175, 0.8, 0.014)],
  letterIn: [{ at: 0.86, from: 180, to: 120, length: 0.1, level: 0.04, rise: 0.01 }],
  lidUp: [
    { at: 0, from: 300, to: 165, length: 0.11, level: 0.08, rise: 0.005 },
    { at: 0.02, from: 262, to: 392, length: 0.5, level: 0.045, rise: 0.14 },
    ...[784, 988, 1175, 1568].map((pitch, i) => bell(0.16 + i * 0.085, pitch, 0.75, 0.017)),
  ],
  lidDown: [
    bell(0, 1175, 0.4, 0.013),
    bell(0.09, 784, 0.4, 0.013),
    { at: 0.24, from: 250, to: 125, length: 0.14, level: 0.1, rise: 0.005 },
    { at: 0.25, from: 1319, to: 1312, length: 0.36, level: 0.012, rise: 0.006 },
    { at: 0.39, from: 230, to: 130, length: 0.08, level: 0.035, rise: 0.005 },
  ],
};

function tone(ctx: BaseAudioContext, n: Tone, start: number, out: AudioNode = ctx.destination) {
  const t = start + n.at;
  const note = ctx.createOscillator();
  const volume = ctx.createGain();
  note.frequency.setValueAtTime(n.from, t);
  note.frequency.exponentialRampToValueAtTime(n.to, t + n.length);
  volume.gain.setValueAtTime(0.0001, t);
  volume.gain.linearRampToValueAtTime(n.level, t + n.rise);
  volume.gain.exponentialRampToValueAtTime(0.0001, t + n.length);
  note.connect(volume).connect(out);
  note.start(t);
  note.stop(t + n.length + 0.02);
}
const PAPER_TOP = 1900; // Hz, where the hiss is taken off

/** Even noise that swells a little here and there, never twice the same. */
function noise(ctx: BaseAudioContext, length: number, flutter = 0) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  const step = ctx.sampleRate * 0.05;
  const swell = Array.from({ length: Math.ceil(samples.length / step) + 1 }, () => 0.75 + Math.random() * 0.25);
  for (let i = 0; i < samples.length; i++) {
    const n = Math.floor(i / step);
    const part = (1 - Math.cos((Math.PI * (i % step)) / step)) / 2;
    const s = i / ctx.sampleRate;
    const shake = 1 - flutter * (0.5 + 0.5 * Math.cos(2 * Math.PI * (14 + (26 * s) / length) * s));
    samples[i] = (Math.random() * 2 - 1) * (swell[n] + (swell[n + 1] - swell[n]) * part) * shake;
  }
  return buffer;
}

/** Comes and goes like a breath, without a corner anywhere. */
const breath = (peak: number, level: number) =>
  Float32Array.from({ length: 65 }, (_, i) => {
    const x = i / 64;
    return level * Math.sin((Math.PI / 2) * (x < peak ? x / peak : (1 - x) / (1 - peak))) ** 2;
  });

function brush(ctx: BaseAudioContext, b: Brush, start: number, out: AudioNode = ctx.destination) {
  const t = start + b.at;
  const paper = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const soft = ctx.createBiquadFilter();
  const volume = ctx.createGain();
  paper.buffer = noise(ctx, b.length, b.flutter);
  band.type = "bandpass";
  band.Q.value = 0.7;
  band.frequency.setValueAtTime(b.from, t);
  band.frequency.exponentialRampToValueAtTime(b.to, t + b.length);
  soft.type = "lowpass";
  soft.Q.value = 0;
  soft.frequency.value = PAPER_TOP;
  volume.gain.setValueAtTime(0, 0);
  volume.gain.setValueCurveAtTime(breath(b.peak, b.level), t, b.length);
  paper.connect(band).connect(soft).connect(volume).connect(out);
  paper.start(t);
}

/** `bright` is the higher part, in times the low one, and `share` is how much of the level it takes.
 * Nothing above `top` Hz gets through, and `rise` is how many seconds a knock takes to sound. */
const WOOD = { bright: 3, share: 0.4, top: 2400, rise: 0.004 };
const FELT = { bright: 2, share: 0.5, top: 1000, rise: 0.016 };
const SOFT = new Set<Sound>(["closer", "away", "lidLoose", "thump", "hop", "munch", "pat", "door", "drum", "coin"]);

export function schedule(ctx: BaseAudioContext, sound: Sound, start: number, out: AudioNode = ctx.destination) {
  const { bright, share, top, rise } = SOFT.has(sound) ? FELT : WOOD;
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = top;
  damp.connect(out);
  const note = (t: number, from: number, to: number, length: number, level: number) => {
    const tone = ctx.createOscillator();
    const volume = ctx.createGain();
    tone.frequency.setValueAtTime(from, t);
    tone.frequency.exponentialRampToValueAtTime(to, t + length * 0.6);
    volume.gain.setValueAtTime(0.0001, t);
    volume.gain.exponentialRampToValueAtTime(level, t + rise);
    volume.gain.exponentialRampToValueAtTime(0.0001, t + length);
    tone.connect(volume).connect(damp);
    tone.start(t);
    tone.stop(t + length + 0.02);
  };
  for (const b of PAPER[sound] ?? []) brush(ctx, b, start, out);
  for (const n of TONES[sound] ?? []) tone(ctx, n, start, out);
  for (const k of SOUNDS[sound]) {
    note(start + k.at, k.from, k.to, k.length, k.level * (1 - share));
    note(start + k.at, k.from * bright, k.to * bright, k.length * 0.8, k.level * share);
  }
}

const STUCK_MS = 400;
let ctx: AudioContext | null = null;

/** Lets go of the sound output. The next sound opens a new one. */
function drop() {
  const old = ctx;
  ctx = null;
  if (old && old.state !== "closed") void old.close().catch(() => {});
}

const allowed = () =>
  settings().sounds && (!navigator.userActivation || navigator.userActivation.hasBeenActive);

/** On a computer, opening the first sound output holds up the page for about a fifth of a second. So it
 * is opened ahead, in a quiet moment, and not by the click that also starts a movement. It stays silent. */
export function openAhead() {
  const open = () => {
    if (document.visibilityState === "hidden" || !settings().sounds) return;
    try {
      ctx ??= new AudioContext();
    } catch {
      // No sound on this browser.
    }
  };
  if ("requestIdleCallback" in window) requestIdleCallback(open);
  else setTimeout(open, 600);
}

if (typeof document !== "undefined") {
  // A phone opens it with the first tap. Only the treehouse asks for it earlier.
  const mouse = () => matchMedia("(hover: hover) and (pointer: fine)").matches && openAhead();
  if (document.readyState === "complete") mouse();
  else window.addEventListener("load", mouse, { once: true });
  // After a phone call, another app or a locked screen, an old output can stay silent for good
  // while it still says it is running. So it is never kept while the page is out of sight.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") drop();
    else mouse();
  });
  // A phone's speaker takes a moment to wake and would swallow a sound this short, so it is woken
  // when the finger lands, before the tap is complete.
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!allowed() || !(e.target instanceof Element) || !e.target.closest("a, button, [data-sound]")) return;
      try {
        ctx ??= new AudioContext();
        void ctx.resume().catch(() => {});
      } catch {
        // No sound on this browser.
      }
    },
    { passive: true },
  );
}

type Playing = { stopped: boolean; volume?: GainNode };

/** Browsers stay silent until the reader's first tap, so earlier sounds are dropped, not saved up.
 * Returns what ends the sound early. */
export function play(sound: Sound): () => void {
  const playing: Playing = { stopped: false };
  begin(sound, playing, false);
  return () => {
    playing.stopped = true;
    const { volume } = playing;
    // Cut off in the middle of a wave it would click.
    volume?.gain.setTargetAtTime(0, volume.context.currentTime, 0.012);
  };
}

function begin(sound: Sound, playing: Playing, again: boolean) {
  try {
    if (!allowed()) return;
    ctx ??= new AudioContext();
    const c = ctx;
    const asleep = c.state !== "running";
    const stuck = setTimeout(() => {
      if (ctx === c) drop();
      if (!again && !playing.stopped) begin(sound, playing, true);
    }, STUCK_MS);
    c.resume().then(
      () => {
        clearTimeout(stuck);
        if (c.state !== "running" || playing.stopped) return;
        playing.volume = c.createGain();
        playing.volume.connect(c.destination);
        schedule(c, sound, c.currentTime + (asleep ? 0.06 : 0.01), playing.volume);
      },
      () => {}, // closed meanwhile, or stuck: the timer opens a new one
    );
  } catch {
    // No sound on this browser. Everything else still works.
  }
}

export function followFeedback(on: boolean) {
  navigator.vibrate?.(on ? 12 : 6);
  play(on ? "follow" : "unfollow");
}

// Letters brushing past each other, and against the glass. These follow the reader's hand many times a
// second, so they are never saved up for later and never closer together than their gap.
const last = { rustle: 0, clink: 0 };
function now(kind: keyof typeof last, gap: number): AudioContext | null {
  const at = performance.now();
  if (!ctx || ctx.state !== "running" || !allowed() || at - last[kind] < gap) return null;
  last[kind] = at;
  return ctx;
}

/** `much` is from 0 to 1. */
export function scheduleRustle(c: BaseAudioContext, much: number, start: number) {
  const from = 800 + Math.random() * 500;
  const to = from * (0.7 + Math.random() * 0.7);
  brush(c, { at: 0, from, to, length: 0.19 + Math.random() * 0.08, peak: 0.4, level: 0.03 + 0.05 * much }, start);
}
export function rustle(much: number) {
  const c = now("rustle", 85);
  if (c) scheduleRustle(c, much, c.currentTime);
}

export function scheduleClink(c: BaseAudioContext, much: number, start: number, which: number) {
  const pitch = [1175, 1319, 1568][which];
  tone(c, { at: 0, from: pitch, to: pitch * 0.995, length: 0.34, level: 0.006 + 0.012 * much, rise: 0.004 }, start);
  tone(c, { at: 0, from: 240, to: 170, length: 0.09, level: 0.02 * much + 0.001, rise: 0.006 }, start);
}
export function clink(much: number) {
  const c = now("clink", 170);
  if (c) scheduleClink(c, much, c.currentTime, Math.floor(Math.random() * 3));
}
