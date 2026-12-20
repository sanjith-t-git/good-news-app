"use client";

// What this reader tends to like, worked out on this device from what they follow and open. Time
// spent reading is left out on purpose: the order should help readers, not keep them scrolling.

import { followed } from "./follows";
import { kept } from "./keeps";
import type { Trait } from "./mix";
import { settings } from "./settings";
import type { StoryCategory } from "./taxonomy";

const KEY = "goody.taste";
const KEEP = 1000;
const DAY = 86_400_000;

/** A story this reader has met, what it was about, whether they opened it, and on which day. */
export type Met = { id: number; about: Trait; opened: boolean; day: number };
type Saved = [id: number, kind: string | null, topic: string | null, country: string | null, opened: 0 | 1, day: number];

/** Above 0 means liked more than usual, below 0 less. Something never met is not listed. */
export type Taste = Record<keyof Trait, Record<string, number>>;

const HALF_LIFE = 30; // days until a choice counts half as much
const OPENED = 0.5; // next to 1 for following
const DOUBT = 12; // how many stories of one sort it takes to believe a pattern halfway
const ENOUGH = 3; // likes before the order reacts fully
const WEIGHT: Record<keyof Trait, number> = { kind: 1, topic: 1, country: 0.5 };
const SORTS = Object.keys(WEIGHT) as (keyof Trait)[];

/** Compares how often the reader likes each sort of story with how often they like any story. So a
 * sort that is simply common doesn't win, and one lucky story doesn't decide much. null until
 * there is something to go on. */
export function tasteOf(met: Met[], follows: ReadonlySet<number>, today: number): Taste | null {
  let all = 0;
  let liked = 0;
  const sums: Record<keyof Trait, Map<string, [met: number, liked: number]>> = {
    kind: new Map(),
    topic: new Map(),
    country: new Map(),
  };
  for (const m of met) {
    const age = 0.5 ** (Math.max(0, today - m.day) / HALF_LIFE);
    const like = follows.has(m.id) ? age : m.opened ? OPENED * age : 0;
    all += age;
    liked += like;
    for (const sort of SORTS) {
      const value = m.about[sort];
      if (!value) continue;
      const [n, l] = sums[sort].get(value) ?? [0, 0];
      sums[sort].set(value, [n + age, l + like]);
    }
  }
  if (!liked) return null;
  const usual = (liked + 1) / (all + 10);
  const sure = Math.min(1, liked / ENOUGH);
  const taste: Taste = { kind: {}, topic: {}, country: {} };
  for (const sort of SORTS) {
    for (const [value, [n, l]] of sums[sort]) {
      const lift = Math.log((l + usual * DOUBT) / (n + DOUBT) / usual);
      // Passing a story by says less than choosing one.
      taste[sort][value] = WEIGHT[sort] * sure * (lift < 0 ? lift / 2 : lift);
    }
  }
  return taste;
}

/** How well a story fits, from -0.6 to 1.5. 0 is neutral. */
export const fit = (taste: Taste, about: Trait): number => {
  const sum = SORTS.reduce((s, sort) => s + (taste[sort][about[sort] ?? ""] ?? 0), 0);
  return Math.max(-0.6, Math.min(1.5, sum));
};

// ------------------------------------------------------------------ kept on this device

let held: Met[] = []; // used when storage is blocked
const about = new Map<number, Trait>(); // what the stories on screen are about

function read(): Met[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(v)) return [];
    return (v as Saved[])
      .filter((r) => Array.isArray(r) && Number.isSafeInteger(r[0]) && Number.isFinite(r[5]))
      .map(([id, kind, topic, country, opened, day]) => ({
        id,
        about: { kind, topic: topic as Trait["topic"], country },
        opened: opened === 1,
        day,
      }));
  } catch {
    return held;
  }
}

function keep(met: Met[]) {
  held = met.slice(-KEEP);
  const rows = held.map(
    (m): Saved => [m.id, m.about.kind, m.about.topic, m.about.country, m.opened ? 1 : 0, m.day],
  );
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    // Storage is blocked: remembered until the page closes.
  }
}

const today = () => Math.floor(Date.now() / DAY);

/** Remembers stories that were seen or followed, as far as it is known what they are about. */
export function meet(ids: number[]) {
  if (!settings().personal) return;
  const met = read();
  const known = new Set(met.map((m) => m.id));
  const day = today();
  const added = [...new Set(ids)].flatMap((id) => {
    const trait = about.get(id);
    return trait && !known.has(id) ? [{ id, about: trait, opened: false, day }] : [];
  });
  if (added.length) keep([...met, ...added]);
}

/** Takes note of what the stories in a list are about, and catches up on those already met: on a
 * new phone, the seen and followed stories arrive with the account. */
export function learn(traits: Record<number, Trait>, seen: number[]) {
  for (const [id, trait] of Object.entries(traits)) about.set(Number(id), trait);
  meet([...seen, ...followed(), ...kept()]);
}

export function open(id: number, trait: Trait) {
  about.set(id, trait);
  if (!settings().personal) return;
  const met = read();
  if (met.some((m) => m.id === id && m.opened)) return;
  keep([...met.filter((m) => m.id !== id), { id, about: trait, opened: true, day: today() }]);
}

export function forgetTaste() {
  held = [];
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked: nothing was kept.
  }
}

/** The topics this reader picks more than others, the clearest first. */
export function favorites(): StoryCategory[] {
  const topics = Object.entries(taste()?.topic ?? {}) as [StoryCategory, number][];
  return topics
    .filter(([, lift]) => lift > 0.1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([topic]) => topic);
}

/** null when the reader turned it off, or there is nothing to go on yet. */
export const taste = (): Taste | null =>
  settings().personal ? tasteOf(read(), new Set([...followed(), ...kept()]), today()) : null;
