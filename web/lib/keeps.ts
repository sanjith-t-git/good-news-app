"use client";

// Completed stories a reader keeps for their treehouse, with the day each was kept. They are kept on this
// device, and with an account also there (account.ts).

import { useSyncExternalStore } from "react";
import { noteKeep } from "./outbox";
import { followFeedback } from "./sound";

export type Kept = { id: number; day: string };

const KEY = "goody.kept";
const NONE: Kept[] = [];
let raw: string | null = null;
let list: Kept[] = NONE;
const listeners = new Set<() => void>();

const isKept = (v: unknown): v is Kept =>
  typeof v === "object" &&
  v !== null &&
  Number.isSafeInteger((v as Kept).id) &&
  /^\d{4}-\d{2}-\d{2}$/.test(String((v as Kept).day));

function snapshot(): Kept[] {
  let now: string | null = null;
  try {
    now = localStorage.getItem(KEY);
  } catch {
    return list; // storage is blocked: keeps last until the page closes
  }
  if (now !== raw) {
    raw = now;
    try {
      const v: unknown = JSON.parse(now ?? "[]");
      list = Array.isArray(v) ? v.filter(isKept) : NONE;
    } catch {
      list = NONE;
    }
  }
  return list;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}

/** Kept stories, newest first. null until the browser has been asked. */
export function useKeeps(): Kept[] | null {
  return useSyncExternalStore<Kept[] | null>(subscribe, snapshot, () => null);
}

/** Today on the reader's own clock, as 2027-06-08. */
export function localDay(at = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

export function toggleKeep(id: number) {
  const had = snapshot();
  const on = !had.some((k) => k.id === id);
  followFeedback(on);
  const day = localDay();
  writeKeeps(on ? [{ id, day }, ...had] : had.filter((k) => k.id !== id));
  noteKeep(id, on ? day : null);
}

export const keeps = () => snapshot();
export const kept = () => snapshot().map((k) => k.id);

/** Also takes over a list from the account, without sending it back there. */
export function writeKeeps(next: Kept[]) {
  const trimmed = next.slice(0, 500);
  try {
    localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    list = trimmed;
  }
  listeners.forEach((fn) => fn());
}
