"use client";

// Changes made on this device that the account doesn't have yet. They are written down first and
// sent afterwards, so nothing is lost when the phone is offline or the page closes.

import type { Stamp } from "./passport";

const KEY = "goody.outbox";
/** Whose lists this device holds. Empty when nobody has signed in, or after signing out. */
const OWNER = "goody.account";

export type Outbox = { follow: Record<string, boolean>; seen: number[]; stamps: Stamp[]; settings: boolean };
const EMPTY: Outbox = { follow: {}, seen: [], stamps: [], settings: false };

let wake: (() => void) | null = null;
export const onNote = (fn: () => void) => (wake = fn);
export const sendSoon = () => wake?.();

export function owner(): string | null {
  try {
    return localStorage.getItem(OWNER);
  } catch {
    return null;
  }
}

export function setOwner(id: string | null) {
  if (id) localStorage.setItem(OWNER, id);
  else {
    localStorage.removeItem(OWNER);
    localStorage.removeItem(KEY);
  }
}

export function outbox(): Outbox {
  try {
    return { ...EMPTY, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Outbox>) };
  } catch {
    return EMPTY;
  }
}

function keep(next: Outbox) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage is full or blocked: the change stays on this device.
  }
}

export function note(kind: "follow" | "seen", id: number, on: boolean): void;
export function note(kind: "settings"): void;
export function note(kind: "follow" | "seen" | "settings", id = 0, on = true) {
  if (!owner()) return;
  const now = outbox();
  if (kind === "follow") keep({ ...now, follow: { ...now.follow, [id]: on } });
  else if (kind === "seen") keep({ ...now, seen: [...now.seen.filter((n) => n !== id), id].slice(-2000) });
  else keep({ ...now, settings: true });
  wake?.();
}

export function noteStamp(stamp: Stamp) {
  if (!owner()) return;
  const now = outbox();
  keep({ ...now, stamps: [...now.stamps, stamp] });
  wake?.();
}

/** Crosses off what was sent, but not what has changed again since. */
export function crossOff(sent: Outbox) {
  const now = outbox();
  keep({
    follow: Object.fromEntries(Object.entries(now.follow).filter(([id, on]) => sent.follow[id] !== on)),
    seen: now.seen.filter((id) => !sent.seen.includes(id)),
    stamps: now.stamps.filter((s) => !sent.stamps.some((t) => t.country === s.country)),
    settings: now.settings && !sent.settings,
  });
}

export const isEmpty = (o: Outbox) => !Object.keys(o.follow).length && !o.seen.length && !o.stamps.length && !o.settings;

/** The account's follows with this device's unsent changes on top. */
export function withChanges(account: number[], follow: Outbox["follow"]): number[] {
  const kept = account.filter((id) => follow[id] !== false);
  const added = Object.keys(follow).map(Number).filter((id) => follow[id] && !kept.includes(id));
  return [...added.reverse(), ...kept];
}
