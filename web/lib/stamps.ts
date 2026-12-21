"use client";

// The stamps in this reader's passport. They are kept on this device, and with an account also there
// (account.ts).

import { useSyncExternalStore } from "react";
import { noteStamp } from "./outbox";
import { continentOf, type Stamp } from "./passport";
import { play } from "./sound";

const KEY = "goody.stamps";
/** How long a story has to stay open before it counts as read. */
export const READ_MS = 4000;
const STEP_MS = 250;
const NONE: Stamp[] = [];
let raw: string | null = null;
let list: Stamp[] = NONE;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());

const isStamp = (v: unknown): v is Stamp => {
  const s = v as Partial<Stamp> | null;
  return (
    typeof s === "object" &&
    s !== null &&
    typeof s.country === "string" &&
    continentOf(s.country) !== undefined &&
    (s.story === null || Number.isSafeInteger(s.story)) &&
    Number.isFinite(s.at)
  );
};

function snapshot(): Stamp[] {
  let now: string | null = null;
  try {
    now = localStorage.getItem(KEY);
  } catch {
    return list; // storage is blocked: stamps last until the page closes
  }
  if (now !== raw) {
    raw = now;
    try {
      const v: unknown = JSON.parse(now ?? "[]");
      list = Array.isArray(v) ? v.filter(isStamp) : NONE;
    } catch {
      list = NONE;
    }
  }
  return list;
}

function write(next: Stamp[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    list = next;
  }
  tell();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}

/** null until the browser has been asked. */
export const useStamps = () => useSyncExternalStore<Stamp[] | null>(subscribe, snapshot, () => null);
export const stamps = () => snapshot();

/** Puts together what two devices have. The earliest story read from a country is the one that counts. */
export function together(a: Stamp[], b: Stamp[]): Stamp[] {
  const first = new Map<string, Stamp>();
  for (const s of [...a, ...b]) {
    const had = first.get(s.country);
    if (!had || s.at < had.at) first.set(s.country, s);
  }
  return [...first.values()].sort((x, y) => x.at - y.at);
}

/** Takes over stamps from the account, without sending them back there. */
export const addStamps = (more: Stamp[]) => write(together(snapshot(), more.filter(isStamp)));
export const forgetStamps = () => {
  arrived = null;
  place = COVER;
  write([]);
};

// The latest stamp, while the reader is being told about it.
let arrived: Stamp | null = null;
export const useArrival = () => useSyncExternalStore(subscribe, () => arrived, () => null);
export function closeArrival() {
  if (!arrived) return;
  arrived = null;
  tell();
}

/** Where the passport is open: at a page, or wherever a country's stamp is. Kept by name and not by
 * number, because a new stamp can add a page further forward. Turning to a page is `still` when it is
 * simply there, without a movement. */
export type Place = { at: string; still: boolean };
const COVER: Place = { at: "cover", still: true };
let place = COVER;
export const usePlace = () => useSyncExternalStore(subscribe, () => place, () => COVER);
export function openAt(at: string, still = false) {
  place = { at, still };
  tell();
}

/** Starts reading a story. The country is stamped once the page has been in sight for long enough, and
 * the returned function stops the clock. */
export function readStory(story: number, country: string | null) {
  if (!country || !continentOf(country) || snapshot().some((s) => s.country === country)) return () => {};
  let ms = 0;
  const clock = setInterval(() => {
    if (document.visibilityState !== "visible") return;
    ms += STEP_MS;
    if (ms < READ_MS) return;
    clearInterval(clock);
    const had = snapshot();
    if (had.some((s) => s.country === country)) return; // meanwhile, in another tab
    const stamp = { country, story, at: Date.now() };
    arrived = stamp;
    write([...had, stamp]);
    noteStamp(stamp);
    navigator.vibrate?.(14);
    play("stamp");
  }, STEP_MS);
  return () => clearInterval(clock);
}
