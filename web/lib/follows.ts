"use client";

// Followed stories are kept on this device. With an account they are also saved there (account.ts).

import { useSyncExternalStore } from "react";
import { note } from "./outbox";
import { followFeedback } from "./sound";

const KEY = "goody.following";
const NONE: number[] = [];
let raw: string | null = null;
let ids: number[] = NONE;
const listeners = new Set<() => void>();

function snapshot(): number[] {
  let now: string | null = null;
  try {
    now = localStorage.getItem(KEY);
  } catch {
    return ids; // storage is blocked: follows last until the page closes
  }
  if (now !== raw) {
    raw = now;
    try {
      const v: unknown = JSON.parse(now ?? "[]");
      ids = Array.isArray(v) ? v.filter((n) => Number.isSafeInteger(n)) : NONE;
    } catch {
      ids = NONE;
    }
  }
  return ids;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}

/** Calls back whenever the list has changed. */
export const onFollows = (fn: () => void) => subscribe(fn);

/** Followed story ids, newest first. null until the browser has been asked. */
export function useFollows(): number[] | null {
  return useSyncExternalStore<number[] | null>(subscribe, snapshot, () => null);
}

export function toggleFollow(id: number) {
  const had = snapshot();
  followFeedback(!had.includes(id));
  save(had.includes(id) ? had.filter((n) => n !== id) : [id, ...had]);
}

/** Takes a story off the list without a sound, and returns where it was. */
export function dropFollow(id: number): number {
  const had = snapshot();
  save(had.filter((n) => n !== id));
  return had.indexOf(id);
}

/** Puts a story back where it was. */
export function putBackFollow(id: number, at: number) {
  followFeedback(true);
  const rest = snapshot().filter((n) => n !== id);
  save([...rest.slice(0, at), id, ...rest.slice(at)]);
}

function save(list: number[]) {
  const next = list.slice(0, 200);
  const had = snapshot();
  for (const id of next) if (!had.includes(id)) note("follow", id, true);
  for (const id of had) if (!next.includes(id)) note("follow", id, false);
  write(next);
}

export const followed = () => snapshot();

/** Takes over a list from the account, without sending it back there. */
export function write(next: number[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    ids = next;
  }
  listeners.forEach((fn) => fn());
}
