"use client";

// What has happened in the stories a reader follows: the list behind Notifications, and the red dot
// that says there is something new in it. It needs no permission and no account. The updates come from
// the site; which of them this reader has seen is kept on this device.

import { useSyncExternalStore } from "react";
import { followed, onFollows } from "./follows";
import type { News } from "./stories";

const KEY = "goody.news";
const MOST_SEEN = 1000;
const AGAIN_MS = 5 * 60_000;

/** `known`: the stories whose updates have been looked up since the reader followed them. What had
 * happened before that is in the list, but isn't new to them. `seen`: updates by their number. */
export type Read = { known: number[]; seen: number[] };
export type NewsState = { list: News[]; unread: ReadonlySet<number>; now: number; failed: boolean } | null;

const NOTHING: Read = { known: [], seen: [] };
const numbers = (v: unknown) => (Array.isArray(v) ? v.filter((n): n is number => Number.isSafeInteger(n)) : []);
let memory = NOTHING; // used when storage is blocked

function read(): Read {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Read> | null;
    return { known: numbers(v?.known), seen: numbers(v?.seen) };
  } catch {
    return memory;
  }
}
function write(next: Read) {
  memory = { known: next.known, seen: next.seen.slice(-MOST_SEEN) };
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Storage is blocked: remembered until the page closes.
  }
}

/** Takes in what the site answered for these followed stories. */
export function takeIn(had: Read, follows: number[], list: News[]): Read {
  const known = new Set(had.known);
  const before = list.filter((n) => !known.has(n.story)).map((n) => n.id);
  return { known: follows, seen: [...new Set([...had.seen, ...before])] };
}
export const unreadOf = ({ seen }: Read, list: News[]) => {
  const old = new Set(seen);
  return new Set(list.filter((n) => !old.has(n.id)).map((n) => n.id));
};

let state: NewsState = null;
let asked = ""; // the stories the list is for
let at = 0;
let turn = 0;
const listeners = new Set<() => void>();
function show(next: NewsState) {
  state = next;
  listeners.forEach((fn) => fn());
}

export async function loadNews() {
  const follows = [...followed()];
  const mine = ++turn;
  asked = follows.join();
  at = Date.now();
  if (!follows.length) {
    write({ ...read(), known: [] });
    return show({ list: [], unread: new Set(), now: at, failed: false });
  }
  try {
    const res = await fetch(`/api/stories?news=${asked}`);
    if (!res.ok) throw new Error(String(res.status));
    const { news, now }: { news: News[]; now: number } = await res.json();
    if (mine !== turn) return; // the follows have changed meanwhile
    const next = takeIn(read(), follows, news);
    write(next);
    show({ list: news, unread: unreadOf(next, news), now, failed: false });
  } catch {
    if (mine !== turn) return;
    at = 0; // so the next look tries again
    show(state ? { ...state, failed: true } : { list: [], unread: new Set(), now: Date.now(), failed: true });
  }
}

/** Counts updates as seen: all of them, or those of one story. */
export function readNews(story?: number) {
  if (!state) return;
  const now = state.list.filter((n) => state!.unread.has(n.id) && (story === undefined || n.story === story)).map((n) => n.id);
  if (!now.length) return;
  const had = read();
  write({ ...had, seen: [...had.seen, ...now] });
  show({ ...state, unread: new Set([...state.unread].filter((id) => !now.includes(id))) });
}

let started = false;
/** Called once when the site opens. Asks for nothing while no story is followed. */
export function startNews() {
  if (started) return;
  started = true;
  let timer = 0;
  onFollows(() => {
    if (followed().join() === asked) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => void loadNews(), 600);
  });
  // Seen in another tab.
  window.addEventListener("storage", (e) => {
    if (e.key === KEY && state) show({ ...state, unread: unreadOf(read(), state.list) });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && followed().length && Date.now() - at > AGAIN_MS) void loadNews();
  });
  void loadNews();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
/** null until the first answer. */
export const useNews = () => useSyncExternalStore<NewsState>(subscribe, () => state, () => null);
export const useUnread = () => useSyncExternalStore(subscribe, () => state?.unread.size ?? 0, () => 0);
