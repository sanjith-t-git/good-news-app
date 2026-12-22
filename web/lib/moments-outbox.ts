"use client";

// Letters for the jar that are not in the reader's account yet. Each is written down here in full, and
// before the jar itself changes, so that a letter can't get lost between this device and the account.

import type { Moment } from "./moments";
import { sendSoon } from "./outbox";

/** Whose account the letters on this device are in. Empty while they are on this device only. */
const OWNER = "goody.moments.account";
const KEY = "goody.moments.outbox";
/** Set aside for somebody whose sign-in ended by itself before everything was sent. */
const KEPT = "goody.moments.kept.";

export type Gone = { id: string; gone: true; at: number };
/** A letter as it is now, or one that was taken out. */
export type Change = Moment | Gone;
export type Changes = Record<string, Change>;
export const isGone = (c: Change): c is Gone => "gone" in c;

export function momentsOwner(): string | null {
  try {
    return localStorage.getItem(OWNER);
  } catch {
    return null;
  }
}

function read(key: string): Changes {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "{}") ?? {}) as Changes;
  } catch {
    return {};
  }
}

/** False if the browser could not store them. */
function put(key: string, changes: Changes): boolean {
  try {
    if (Object.keys(changes).length) localStorage.setItem(key, JSON.stringify(changes));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export const unsentMoments = () => read(KEY);
export const allMomentsSent = () => Object.keys(read(KEY)).length === 0;

/** Writes down a change for the account, and returns how to take that back. null if it couldn't be
 * written down. Before the letters are in an account there is nothing to do: they move in together. */
export function noteMoment(change: Change): (() => void) | null {
  if (!momentsOwner()) return () => {};
  const before = read(KEY);
  if (!put(KEY, { ...before, [change.id]: change })) return null;
  sendSoon();
  return () => void put(KEY, before);
}

/** Crosses off what was sent, but not what has changed again since. */
export function crossOffMoments(sent: Change[]) {
  const now = read(KEY);
  for (const c of sent) if (now[c.id]?.at === c.at) delete now[c.id];
  put(KEY, now);
}

/** From now on, changes are noted for this reader, starting with what was set aside for them. */
export function startNoting(who: string) {
  localStorage.setItem(OWNER, who);
  const kept = read(KEPT + who);
  if (put(KEY, { ...kept, ...read(KEY) })) put(KEPT + who, {});
}

/** The reader is gone from this device. What wasn't sent waits for them, unless it is to be dropped. */
export function stopNoting(drop: boolean) {
  const who = momentsOwner();
  if (!who) return;
  put(KEPT + who, drop ? {} : { ...read(KEPT + who), ...read(KEY) });
  put(KEY, {});
  localStorage.removeItem(OWNER);
}
