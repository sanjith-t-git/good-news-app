"use client";

// Good things that happened to the reader, written down for their jar. They are private: they live on
// this device only, and nothing on the site sends them anywhere.

import { useSyncExternalStore } from "react";
import { localDay } from "./keeps";
import type { Picture } from "./present";

export type Moment = {
  id: string;
  /** The day it happened, as 2027-06-08. */
  day: string;
  text: string;
  /** A second, smaller line. Often empty. */
  more: string;
  picture: Picture;
  /** Which envelope it is in, so that it is the same one every time. */
  look: number;
  /** When it was written or last changed. */
  at: number;
};
export type Draft = Pick<Moment, "day" | "text" | "more" | "picture">;

export const TEXT_MAX = 110;
export const MORE_MAX = 70;
/** The pictures to choose from. */
export const PICTURES = [
  ["cocoa", "A warm drink"], ["teddy", "A teddy"], ["bread", "Bread"], ["bicycle", "A bicycle"],
  ["dog", "A dog"], ["cat", "A cat"], ["sunflowers", "Sunflowers"], ["guitar", "A guitar"],
  ["letter", "A letter"], ["books", "Books"], ["balloons", "Balloons"], ["gifts", "Gifts"],
  ["palette", "Paint"], ["boat", "A boat"], ["mountains", "Mountains"], ["train", "A train"],
  ["houses", "Houses"], ["basket", "A basket"], ["snowman", "A snowman"], ["rainbow", "A rainbow"],
  ["telescope", "A telescope"], ["lights", "Lights"], ["bird", "A bird"], ["heart", "A heart"],
] as const satisfies readonly (readonly [Picture, string])[];

const KEY = "goody.moments";
const MOST = 3000;
const NONE: Moment[] = [];
let raw: string | null = null;
let list: Moment[] = NONE;
const listeners = new Set<() => void>();

const isMoment = (v: unknown): v is Moment => {
  const m = v as Moment;
  return (
    typeof v === "object" &&
    v !== null &&
    typeof m.id === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(m.day)) &&
    typeof m.text === "string" &&
    typeof m.more === "string" &&
    /^[a-z]+$/.test(String(m.picture)) &&
    Number.isSafeInteger(m.look) &&
    m.look >= 0 &&
    Number.isFinite(m.at)
  );
};

/** The latest day first, and the last one written first within a day. */
export const inOrder = (moments: Moment[]) =>
  [...moments].sort((a, b) => b.day.localeCompare(a.day) || b.at - a.at || a.id.localeCompare(b.id));

function snapshot(): Moment[] {
  let now: string | null = null;
  try {
    now = localStorage.getItem(KEY);
  } catch {
    return list; // storage is blocked, so nothing could be written either
  }
  if (now !== raw) {
    raw = now;
    try {
      const v: unknown = JSON.parse(now ?? "[]");
      list = Array.isArray(v) ? inOrder(v.filter(isMoment)) : NONE;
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

/** null until the browser has been asked. */
export const useMoments = () => useSyncExternalStore<Moment[] | null>(subscribe, snapshot, () => null);

/** False if the browser could not store them. A memory is never dropped without saying so. */
function write(next: Moment[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return false;
  } finally {
    listeners.forEach((fn) => fn());
  }
  return true;
}

/** randomUUID() is missing on pages without https, such as a preview on the home network. */
function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** The first envelope that no other letter is in, so no two look the same. */
export function freeLook(moments: Moment[]) {
  const used = new Set(moments.map((m) => m.look));
  let look = 0;
  while (used.has(look)) look++;
  return look;
}

/** One line of at most `most` characters, never cut through the middle of an emoji. */
const line = (text: string, most: number) => {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= most ? clean : clean.slice(0, most).replace(/[\uD800-\uDBFF]$/, "").trim();
};
/** What will be saved, or null when nothing was written. A day in the future becomes today. */
export function tidy(draft: Draft, today = localDay()): Draft | null {
  const text = line(draft.text, TEXT_MAX);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(draft.day) && draft.day <= today ? draft.day : today;
  return text ? { ...draft, day, text, more: line(draft.more, MORE_MAX) } : null;
}

/** The new moment's id, or null if it could not be saved. */
export function addMoment(draft: Draft): string | null {
  const clean = tidy(draft);
  const now = snapshot();
  if (!clean || now.length >= MOST) return null;
  const moment = { ...clean, id: newId(), look: freeLook(now), at: Date.now() };
  return write([moment, ...now]) ? moment.id : null;
}

export function changeMoment(id: string, draft: Draft): boolean {
  const clean = tidy(draft);
  return clean !== null && write(snapshot().map((m) => (m.id === id ? { ...m, ...clean, at: Date.now() } : m)));
}

export const removeMoment = (id: string): boolean => write(snapshot().filter((m) => m.id !== id));

/** "Monday, December 21", with the year once it is not this year. */
export function longDay(day: string, today = localDay()) {
  const year = day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year, timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

export const FITS = 27;
/** The letters lying in the jar. When there are more than fit, the latest ones are always there, and
 * the rest change every day, so an old one turns up again. `also` is one that has to be there. */
export function inJar(all: Moment[], today = localDay(), also?: string): Moment[] {
  if (all.length <= FITS) return all;
  const first = all.filter((m) => m.id === also);
  const moments = [...first, ...all.filter((m) => m.id !== also)];
  const latest = Math.ceil(FITS / 2);
  const luck = (m: Moment) => {
    let h = 2166136261;
    for (const c of m.id + today) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    return h;
  };
  const older = moments.slice(latest).sort((a, b) => luck(a) - luck(b)).slice(0, FITS - latest);
  return [...moments.slice(0, latest), ...older];
}
