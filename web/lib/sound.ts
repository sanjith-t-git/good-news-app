// Small wooden sounds, made by the browser, so there are no sound files to load. They are meant to
// be felt more than heard: keep new ones at or below these levels.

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
  tick: [{ at: 0, from: 620, to: 430, length: 0.045, level: 0.04 }],
} satisfies Record<string, Knock[]>;
export type Sound = keyof typeof SOUNDS;

export function schedule(ctx: BaseAudioContext, sound: Sound, start: number) {
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = 900;
  damp.connect(ctx.destination);
  for (const k of SOUNDS[sound]) {
    const t = start + k.at;
    const tone = ctx.createOscillator();
    const volume = ctx.createGain();
    tone.frequency.setValueAtTime(k.from, t);
    tone.frequency.exponentialRampToValueAtTime(k.to, t + k.length * 0.6);
    volume.gain.setValueAtTime(0.0001, t);
    volume.gain.exponentialRampToValueAtTime(k.level, t + 0.004);
    volume.gain.exponentialRampToValueAtTime(0.0001, t + k.length);
    tone.connect(volume).connect(damp);
    tone.start(t);
    tone.stop(t + k.length + 0.02);
  }
}

let ctx: AudioContext | null = null;

/** Browsers stay silent until the reader's first tap, so earlier sounds are dropped, not saved up. */
export function play(sound: Sound) {
  try {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    ctx ??= new AudioContext();
    const c = ctx;
    void c.resume().then(() => schedule(c, sound, c.currentTime + 0.01));
  } catch {
    // No sound on this browser. Everything else still works.
  }
}

export function followFeedback(on: boolean) {
  navigator.vibrate?.(on ? 12 : 6);
  play(on ? "follow" : "unfollow");
}
