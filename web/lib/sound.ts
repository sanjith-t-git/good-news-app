// Small wooden sounds, made by the browser, so there are no sound files to load. They are meant to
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
} satisfies Record<string, Knock[]>;
export type Sound = keyof typeof SOUNDS;

/** `bright` is the higher part, in times the low one, and `share` is how much of the level it takes.
 * Nothing above `top` Hz gets through, and `rise` is how many seconds a knock takes to sound. */
const WOOD = { bright: 3, share: 0.4, top: 2400, rise: 0.004 };
const FELT = { bright: 2, share: 0.5, top: 1000, rise: 0.016 };

export function schedule(ctx: BaseAudioContext, sound: Sound, start: number) {
  const { bright, share, top, rise } = sound === "closer" || sound === "away" ? FELT : WOOD;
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
