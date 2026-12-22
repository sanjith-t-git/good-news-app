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
} satisfies Record<string, Knock[]>;
export type Sound = keyof typeof SOUNDS;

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
};

/** A pure note, for glass and small bells. `rise` is how many seconds it takes to sound. */
type Tone = { at: number; from: number; to: number; length: number; level: number; rise: number };
const CORK: Tone = { at: 0.03, from: 210, to: 430, length: 0.13, level: 0.07, rise: 0.012 };
const bell = (at: number, pitch: number, length: number, level: number): Tone => ({ at, from: pitch, to: pitch, length, level, rise: 0.012 });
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

function tone(ctx: BaseAudioContext, n: Tone, start: number) {
  const t = start + n.at;
  const note = ctx.createOscillator();
  const volume = ctx.createGain();
  note.frequency.setValueAtTime(n.from, t);
  note.frequency.exponentialRampToValueAtTime(n.to, t + n.length);
  volume.gain.setValueAtTime(0.0001, t);
  volume.gain.linearRampToValueAtTime(n.level, t + n.rise);
  volume.gain.exponentialRampToValueAtTime(0.0001, t + n.length);
  note.connect(volume).connect(ctx.destination);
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

function brush(ctx: BaseAudioContext, b: Brush, start: number) {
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
  paper.connect(band).connect(soft).connect(volume).connect(ctx.destination);
  paper.start(t);
}

/** `bright` is the higher part, in times the low one, and `share` is how much of the level it takes.
 * Nothing above `top` Hz gets through, and `rise` is how many seconds a knock takes to sound. */
const WOOD = { bright: 3, share: 0.4, top: 2400, rise: 0.004 };
const FELT = { bright: 2, share: 0.5, top: 1000, rise: 0.016 };
const SOFT = new Set<Sound>(["closer", "away", "lidLoose"]);

export function schedule(ctx: BaseAudioContext, sound: Sound, start: number) {
  const { bright, share, top, rise } = SOFT.has(sound) ? FELT : WOOD;
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = top;
  damp.connect(ctx.destination);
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
  for (const b of PAPER[sound] ?? []) brush(ctx, b, start);
  for (const n of TONES[sound] ?? []) tone(ctx, n, start);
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

if (typeof document !== "undefined") {
  // After a phone call, another app or a locked screen, an old output can stay silent for good
  // while it still says it is running. So it is never kept while the page is out of sight.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") drop();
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

/** Browsers stay silent until the reader's first tap, so earlier sounds are dropped, not saved up. */
export function play(sound: Sound, again = false) {
  try {
    if (!allowed()) return;
    ctx ??= new AudioContext();
    const c = ctx;
    const asleep = c.state !== "running";
    const stuck = setTimeout(() => {
      if (ctx === c) drop();
      if (!again) play(sound, true);
    }, STUCK_MS);
    c.resume().then(
      () => {
        clearTimeout(stuck);
        if (c.state === "running") schedule(c, sound, c.currentTime + (asleep ? 0.06 : 0.01));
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
export function rustle(much: number) {
  const c = now("rustle", 85);
  if (!c) return;
  const from = 800 + Math.random() * 500;
  const to = from * (0.7 + Math.random() * 0.7);
  brush(c, { at: 0, from, to, length: 0.19 + Math.random() * 0.08, peak: 0.4, level: 0.03 + 0.05 * much }, c.currentTime);
}

export function clink(much: number) {
  const c = now("clink", 170);
  if (!c) return;
  const pitch = [1175, 1319, 1568][Math.floor(Math.random() * 3)];
  tone(c, { at: 0, from: pitch, to: pitch * 0.995, length: 0.34, level: 0.006 + 0.012 * much, rise: 0.004 }, c.currentTime);
  tone(c, { at: 0, from: 240, to: 170, length: 0.09, level: 0.02 * much + 0.001, rise: 0.006 }, c.currentTime);
}
