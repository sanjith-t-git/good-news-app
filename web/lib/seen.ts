"use client";

// Which stories this reader has seen, kept on this device. A list is put in order once, when it is
// opened or refreshed, so nothing moves under the reader's thumb while they scroll.

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { mix, type Trait } from "./mix";
import { note } from "./outbox";
import type { Card, Feed } from "./stories";
import { fit, forgetTaste, learn, meet, taste, type Taste } from "./taste";

const SEEN = "goody.seen";
const LED = "goody.led";
const KEEP = { [SEEN]: 2000, [LED]: 100 };
type Key = keyof typeof KEEP;
const memory: Record<Key, number[]> = { [SEEN]: [], [LED]: [] }; // used when storage is blocked

function read(key: Key): number[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((n) => Number.isSafeInteger(n)) : [];
  } catch {
    return memory[key];
  }
}

/** Puts an id last, as the latest. */
function remember(key: Key, id: number) {
  store(key, [...read(key).filter((n) => n !== id), id]);
}

function store(key: Key, ids: number[]) {
  const next = ids.slice(-KEEP[key]);
  memory[key] = next;
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // Storage is blocked: remembered until the page closes.
  }
}

export const markSeen = (id: number) => {
  if (read(SEEN).includes(id)) return;
  remember(SEEN, id);
  note("seen", id, true);
  meet([id]);
};
export const seenIds = () => read(SEEN);
export const learnFrom = (feed: Feed) => learn(feed.traits, read(SEEN));

/** Adds what other devices have seen. Lists on screen keep their order until the next refresh. */
export function addSeen(ids: number[]) {
  const here = read(SEEN);
  const known = new Set(here);
  store(SEEN, [...ids.filter((id) => !known.has(id)), ...here]);
}
export function forgetSeen() {
  store(SEEN, []);
  store(LED, []);
  forgetTaste();
  reorder();
}
/** Puts the lists in order anew, for the next time they are opened. */
export function reorder() {
  for (const list of Object.keys(taken) as ListName[]) setHistory(list, nextHistory(list));
}

/** The story on top of a list, so that the next refresh can put another one there. */
export const markLed = (id: number) => remember(LED, id);

/** What was known when the lists were last put in order. `led` runs from oldest to latest. */
export type History = {
  seen: ReadonlySet<number>;
  led: readonly number[];
  version: number;
  taste?: Taste | null;
};
/** Discover and Reels are put in order separately, so refreshing one never moves the other. */
export type ListName = "discover" | "reels";
const taken: Partial<Record<ListName, History>> = {};
const listeners = new Set<() => void>();

const take = (version: number): History => ({
  seen: new Set(read(SEEN)),
  led: read(LED),
  version,
  taste: taste(),
});

/** The order a refresh would give now, with what the reader has seen since the last one. */
export const nextHistory = (list: ListName) => take((taken[list]?.version ?? 0) + 1);

export function setHistory(list: ListName, history: History) {
  taken[list] = history;
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** null on the server and for the first moment in the browser. */
export const useHistory = (list: ListName) =>
  useSyncExternalStore<History | null>(subscribe, () => (taken[list] ??= take(0)), () => null);

const FRONT = 8; // the lead comes from the newest few

/** Unseen stories first, led by one that has not been on top yet (or not for the longest), then
 * the seen ones. What the reader tends to like decides between leads and moves unseen stories up
 * or down. Otherwise both keep the list's own order, with similar stories spread out again
 * where leaving some out has brought them together. */
export function split(
  order: number[],
  history: History | null,
  traits: Feed["traits"] = {},
): { fresh: number[]; old: number[] } {
  if (!history) return { fresh: order, old: [] };
  const { taste } = history;
  const suits = taste ? (about: Trait) => fit(taste, about) : undefined;
  const fresh = order.filter((id) => !history.seen.has(id));
  const old = order.filter((id) => history.seen.has(id));
  if (fresh.length > 1) {
    const turn = (id: number) => history.led.indexOf(id); // -1 when it never led
    const first = Math.min(...fresh.map(turn));
    const worth = (id: number) => (suits && traits[id] ? suits(traits[id]) : 0);
    const lead = fresh
      .filter((id) => turn(id) === first)
      .slice(0, FRONT)
      .reduce((best, id) => (worth(id) > worth(best) ? id : best));
    fresh.splice(fresh.indexOf(lead), 1);
    fresh.unshift(lead);
  }
  // Nothing was left out or moved, and the list arrived mixed.
  if (!suits && fresh.length === order.length && fresh[0] === order[0]) return { fresh, old };
  const first = mix(fresh, traits, [], suits);
  return { fresh: first, old: mix(old, traits, first) };
}

// Pages are drawn many times for each time the order changes.
const orders = new WeakMap<History, WeakMap<number[], ReturnType<typeof split>>>();
function orderOf(feed: Feed, history: History | null) {
  if (!history || feed.sort) return split(feed.order, null);
  const mine = orders.get(history) ?? new WeakMap<number[], ReturnType<typeof split>>();
  orders.set(history, mine);
  const found = mine.get(feed.order) ?? split(feed.order, history, feed.traits);
  mine.set(feed.order, found);
  return found;
}

/** Cards fetched beyond a feed's first ones. null: the story is gone. */
export type Extra = Record<number, Card | null>;

/** The first `show` cards of a feed in this reader's order, as far as they have been fetched. */
export function layOut(feed: Feed, extra: Extra, history: History | null, show: number) {
  const known = new Map<number, Card | null>(feed.cards.map((c) => [c.id, c]));
  for (const id of feed.order) if (extra[id] !== undefined && !known.has(id)) known.set(id, extra[id]);
  const { fresh, old } = orderOf(feed, history);
  const wanted = [...fresh, ...old].slice(0, show);
  const missing = wanted.filter((id) => !known.has(id));
  const ready = missing.length ? wanted.slice(0, wanted.indexOf(missing[0])) : wanted;
  const cardsOf = (ids: number[]) => ids.flatMap((id) => known.get(id) ?? []);
  return {
    fresh: cardsOf(ready.slice(0, fresh.length)),
    old: cardsOf(ready.slice(fresh.length)),
    /** Whether the break between unseen and seen has been reached. */
    reached: old.length > 0 && ready.length >= fresh.length,
    missing,
    more: feed.order.length > wanted.length,
  };
}

export async function fetchCards(ids: number[]): Promise<Extra> {
  const some = ids.slice(0, 200);
  const res = await fetch(`/api/stories?ids=${some.join(",")}`);
  if (!res.ok) throw new Error(String(res.status));
  const { cards } = (await res.json()) as { cards: Card[] };
  const found = new Map(cards.map((c) => [c.id, c]));
  return Object.fromEntries(some.map((id) => [id, found.get(id) ?? null]));
}

/** Everything a refreshed list needs: the latest feed, the reader's new order, and the cards of its
 * first `show` stories. */
export async function freshen(list: ListName, address: string, extra: Extra, show: number) {
  const res = await fetch(address, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(String(res.status));
  const feed = (await res.json()) as Feed;
  const history = nextHistory(list);
  const { missing } = layOut(feed, extra, history, show);
  return { feed, history, extra: missing.length ? await fetchCards(missing) : {} };
}

// Seen means: at least 60% of the story stays on screen for three seconds, for the story nearest
// the middle. Others on screen at the same time need twice as long. Opening a story counts at once.
export const SEEN_MS = 3000;
const STEP_MS = 250;
const onScreen = new Map<Element, { id: number; ms: number }>();
const watched = new Map<Element, number>();
let watcher: IntersectionObserver | null = null;
let clock = 0;

function count() {
  if (document.visibilityState !== "visible") return;
  const middle = window.innerHeight / 2;
  const away = (el: Element) => {
    const r = el.getBoundingClientRect();
    return Math.abs(r.top + r.height / 2 - middle);
  };
  const nearest = [...onScreen.keys()].reduce((a, b) => (away(b) < away(a) ? b : a));
  for (const [el, v] of onScreen) {
    const before = v.ms;
    v.ms += el === nearest ? STEP_MS : STEP_MS / 2;
    if (before < SEEN_MS && v.ms >= SEEN_MS) markSeen(v.id);
  }
}

const tend = () => {
  if (onScreen.size && !clock) clock = window.setInterval(count, STEP_MS);
  if (!onScreen.size && clock) {
    clearInterval(clock);
    clock = 0;
  }
};

/** Put the returned ref on a story's element to notice when it has been seen. */
export function useSeen(id: number) {
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    const target = el.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    watcher ??= new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const story = watched.get(e.target);
          if (e.intersectionRatio >= 0.6 && story !== undefined) {
            if (!onScreen.has(e.target)) onScreen.set(e.target, { id: story, ms: 0 });
          } else onScreen.delete(e.target);
        }
        tend();
      },
      { threshold: [0, 0.6] },
    );
    watched.set(target, id);
    watcher.observe(target);
    return () => {
      watcher?.unobserve(target);
      watched.delete(target);
      onScreen.delete(target);
      tend();
    };
  }, [id]);
  return el;
}

/** Shows a hidden list once it is in this reader's order (see the script in the page layout). */
export function useReveal(ready: boolean) {
  const reveal = useCallback(() => {
    const page = document.documentElement;
    page.removeAttribute("data-sorting");
    // Set after a refresh: the browser may already have gone back to where the reader was.
    if (page.hasAttribute("data-top")) window.scrollTo({ top: 0, behavior: "instant" });
    page.removeAttribute("data-top");
  }, []);
  useEffect(() => {
    if (ready) reveal();
  }, [ready, reveal]);
}
