"use client";

// How many people use Goody, and how many follow each story. Nobody gets an id: this browser remembers
// for itself when it was here first and last, and once a day tells the database only how many days ago
// that was. The database adds one to a counter (supabase/migrations/20261224000000_site_numbers.sql).

import { callOpen, onAccount, reader } from "./account";
import { followed, onFollows } from "./follows";
import { now as installed } from "./install";
import { owner } from "./outbox";

const KEY = "goody.count";
/** The stories this browser has been counted for as a follower without an account. */
const COUNTED = "goody.counted";
/** "1" on the devices of the people who run Goody, whose own visits say nothing. "0" counts even on a
 * copy of the site under test, to try this out. */
const LEFT_OUT = "goody.uncounted";
const LOOK_MS = 3000; // how long a page is in sight before it is a visit

export type Use = "story" | "reels" | "following" | "house" | "jar" | "passport" | "share" | "install" | "tour" | "tour_skipped";
type State = { first: string; last: string; used: string[] };

/** The day where Goody is run from, as the database counts it. */
export const siteDay = (at = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(at);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** What a visit today has to say, and what to remember. null if today is counted already. */
export function visitOn(today: string, had: Partial<State> | null): { age: number; gap: number; next: State } | null {
  if (!had || !isDay(had.first) || !isDay(had.last)) return { age: 0, gap: 0, next: { first: today, last: today, used: [] } };
  const gap = daysBetween(had.last, today);
  if (gap <= 0) return null; // also when the clock was turned back
  return { age: Math.max(daysBetween(had.first, today), gap), gap, next: { first: had.first, last: today, used: [] } };
}

/** Where a first visit came from: the word in a link we shared, or the name of the site it was on. */
export function sourceOf(address: URL, referrer: string): string | undefined {
  const word = address.searchParams.get("from")?.toLowerCase();
  if (word && /^[a-z0-9.-]{1,40}$/.test(word)) return word;
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "").toLowerCase();
    return host && host !== address.hostname && host.length <= 40 ? host : undefined;
  } catch {
    return undefined;
  }
}

/** Robots, people who asked not to be tracked, our own devices and copies of the site under test. */
function leftOut() {
  try {
    const set = localStorage.getItem(LEFT_OUT);
    if (set) return set === "1";
  } catch {
    return true; // nothing can be remembered, so every page would be a first visit
  }
  const asked = navigator as Navigator & { globalPrivacyControl?: boolean };
  return (
    navigator.webdriver ||
    asked.globalPrivacyControl === true ||
    navigator.doNotTrack === "1" ||
    /bot|crawl|spider|slurp|lighthouse|headless/i.test(navigator.userAgent) ||
    /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname)
  );
}
export const leaveOut = () => {
  try {
    localStorage.setItem(LEFT_OUT, "1");
  } catch {
    // Storage is blocked, so nothing is counted here anyway.
  }
};

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}
function keep(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

let source: string | undefined;
const waiting = new Set<Use>();

function visit() {
  if (leftOut()) return;
  const had = read<State>(KEY);
  const now = visitOn(siteDay(), had);
  // Written down first, so that two tabs don't both count it. Taken back if it couldn't be sent.
  if (now && keep(KEY, now.next)) {
    callOpen("count_visit", { p_age: now.age, p_gap: now.gap, p_source: source ?? null }).catch(() => {
      if (had) keep(KEY, had);
      else localStorage.removeItem(KEY);
    });
  }
  for (const what of waiting) send(what);
  waiting.clear();
}

function send(what: Use) {
  const had = read<State>(KEY);
  if (!had || had.used?.includes(what)) return;
  if (keep(KEY, { ...had, used: [...(had.used ?? []), what] })) callOpen("count_use", { p_what: what }).catch(() => {});
}

let counting = false; // from the moment this is a visit
/** Notes that a part of Goody was used today. */
export function used(what: Use) {
  if (typeof window === "undefined" || leftOut()) return;
  if (counting) send(what);
  else waiting.add(what);
}

const PLACES: [RegExp, Use][] = [
  [/^\/story\//, "story"],
  [/^\/reels$/, "reels"],
  [/^\/following$/, "following"],
  [/^\/house\/jar$/, "jar"],
  [/^\/house$/, "house"],
  [/^\/passport$/, "passport"],
];
export function wentTo(path: string) {
  const place = PLACES.find(([is]) => is.test(path));
  if (place) used(place[1]);
}

let telling: Promise<void> = Promise.resolve();
/** Brings the counters in step with what is followed here. An account's follows are counted by the
 * database itself, so with an account this browser isn't a follower of its own. */
function tellFollows(): Promise<void> {
  telling = telling.then(async () => {
    if (reader() === undefined || leftOut()) return;
    const counted = read<number[]>(COUNTED) ?? [];
    const mine = reader() || owner() ? [] : followed();
    const p_on = mine.filter((id) => !counted.includes(id)).slice(0, 200);
    const p_off = counted.filter((id) => !mine.includes(id)).slice(0, 200);
    if (!p_on.length && !p_off.length) return;
    await callOpen("count_follows", { p_on, p_off });
    keep(COUNTED, [...counted.filter((id) => !p_off.includes(id)), ...p_on]);
  }).catch(() => {}); // offline: told the next time
  return telling;
}

/** How many other people follow a story. Throws when that can't be found out. */
export async function othersFollowing(id: number): Promise<number> {
  await tellFollows();
  const p_counted = (read<number[]>(COUNTED) ?? []).includes(id);
  const n = await callOpen<number | null>("other_followers", { p_story: id, p_counted });
  if (typeof n !== "number") throw new Error("no such story");
  return n;
}

let started = false;
/** Called once when the site opens. */
export function startCounting() {
  if (started) return;
  started = true;
  const here = new URL(location.href);
  source = sourceOf(here, document.referrer);
  if (here.searchParams.has("from")) {
    // So that the word doesn't travel on when the reader shares the page.
    here.searchParams.delete("from");
    history.replaceState(history.state, "", here);
  }
  if (installed() === "installed") used("install");
  let timer = 0;
  const look = () => {
    clearTimeout(timer);
    if (document.visibilityState !== "visible") return;
    timer = window.setTimeout(() => {
      counting = true;
      visit();
      void tellFollows();
    }, LOOK_MS);
  };
  look();
  document.addEventListener("visibilitychange", look);
  let soon = 0;
  const later = () => {
    clearTimeout(soon);
    soon = window.setTimeout(() => void tellFollows(), 1500);
  };
  onFollows(later);
  onAccount(later);
}
