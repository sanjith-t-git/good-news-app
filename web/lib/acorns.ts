"use client";

// The acorn that hides in the pictures. Each story's picture gets one try a day, so tapping the same
// one over and over doesn't help, and nobody finds more than one a day. The days they were found on are kept on
// this device, and with an account also there (account.ts).

import { useSyncExternalStore } from "react";
import { localDay } from "./keeps";
import { noteAcorn } from "./outbox";

/** How often a try finds the acorn: 0.01 is one in a hundred. */
export const ACORN_CHANCE = 0.01;

/** A test build has a button that makes one fall. */
export const ACORN_TEST = process.env.NEXT_PUBLIC_ACORN_TEST === "1";

const KEY = "goody.acorns";
type Acorns = { found: string[]; day: string; tried: number[] };
let memory: Acorns | null = null; // used when storage is blocked

function read(): Acorns {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Acorns> | null;
    if (v && Array.isArray(v.found) && Array.isArray(v.tried)) return { found: v.found, day: String(v.day), tried: v.tried };
  } catch {
    if (memory) return memory; // storage is blocked
  }
  return { found: [], day: "", tried: [] };
}

const listeners = new Set<() => void>();
function save(next: Acorns) {
  memory = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Remembered until the page closes.
  }
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}

/** How many hidden acorns the reader has found. */
export const useAcorns = () => useSyncExternalStore(subscribe, () => read().found.length, () => 0);

/** How many the reader has now, if this tap finds one, and 0 if not. */
export function lookForAcorn(story: number, luck = Math.random(), today = localDay()): number {
  const was = read();
  const now = was.day === today ? was : { ...was, day: today, tried: [] };
  if (now.found.includes(today) || now.tried.includes(story)) return 0;
  const found = luck < ACORN_CHANCE;
  save({ ...now, tried: [...now.tried, story], found: found ? [...now.found, today] : now.found });
  if (found) noteAcorn(today);
  return found ? now.found.length + 1 : 0;
}

/** The days acorns were found on. */
export const acornDays = () => read().found.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
/** Takes over acorns from the account, without sending them back there. */
export function addAcorns(days: string[]) {
  const was = read();
  const more = days.filter((d) => !was.found.includes(d));
  if (more.length) save({ ...was, found: [...was.found, ...more].sort() });
}
export const forgetFoundAcorns = () => save({ found: [], day: "", tried: [] });

/** For the test button: today's acorn can be found again. The count stays. */
export function forgetAcorns() {
  const was = read();
  save({ found: was.found.map((d, i) => (d === localDay() ? `earlier ${i}` : d)), day: "", tried: [] });
}
