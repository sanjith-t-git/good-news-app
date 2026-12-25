// The reader's house: a treehouse with one room per month and one shelf per week. No drawing here.

import type { Picture } from "./present";
import shapes from "./souvenirs.json";

/** A souvenir is from a story followed to its end, a keepsake from one that was already finished,
 * and a parcel is a followed story that is still going. */
export type ThingKind = "souvenir" | "keepsake" | "parcel";
export type Thing = {
  story: number;
  title: string;
  country: string | null;
  picture: Picture;
  kind: ThingKind;
  /** The day it was put on the shelf, as 2027-06-08. */
  day: string;
};
/** `key` is the year and month, as 2027-06. There are always four weeks, the last one longer. */
export type Room = { key: string; weeks: Thing[][] };

const WEEK_STARTS = [1, 8, 15, 22];
const number = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
const keyOf = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;

export const weekOf = (day: string) => Math.min(3, Math.floor((Number(day.slice(8)) - 1) / 7));

/** A room for every month from the first thing until now, so a month without stories is a quiet
 * room and not a gap. A reader with nothing yet has this month's room. `since` is a day whose month has
 * a room in any case. */
export function roomsOf(things: Thing[], today: string, since = today): Room[] {
  const last = number(today);
  const first = Math.min(last, number(since), ...things.map((t) => number(t.day)));
  const rooms = Array.from({ length: last - first + 1 }, (_, i): Room => ({
    key: keyOf(first + i),
    weeks: [[], [], [], []],
  }));
  for (const t of [...things].sort((a, b) => a.day.localeCompare(b.day))) {
    rooms[number(t.day) - first]?.weeks[weekOf(t.day)].push(t);
  }
  return rooms;
}

export const yearOf = (key: string) => key.slice(0, 4);

/** A tree has the months of one year. The latest one still grows, and those before it are the archive. */
export function treesOf(rooms: Room[]) {
  const trees = new Map<string, Room[]>();
  for (const r of rooms) trees.set(yearOf(r.key), [...(trees.get(yearOf(r.key)) ?? []), r]);
  return trees;
}

const format = (key: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));
export const monthName = (key: string) => format(key, { month: "long" });
export const monthIndex = (key: string) => number(key) % 12;
/** The last `count` months, ending with this one. */
export const monthsUntil = (key: string, count: number) => Array.from({ length: count }, (_, i) => keyOf(number(key) - count + 1 + i));
export const nextMonth = (key: string) => keyOf(number(key) + 1);

/** The days on a shelf, as "Jun 8–14". */
export function shelfName(key: string, week: number) {
  const days = new Date(Date.UTC(Number(key.slice(0, 4)), monthIndex(key) + 1, 0)).getUTCDate();
  const end = week === 3 ? days : WEEK_STARTS[week] + 6;
  return `${format(key, { month: "short" })} ${WEEK_STARTS[week]}–${end}`;
}

export const dayName = (day: string) => `${monthName(day.slice(0, 7))} ${Number(day.slice(8))}`;

/** "8 kept, 2 still going" */
export function tally(things: Thing[]) {
  const going = things.filter((t) => t.kind === "parcel").length;
  const kept = things.length - going;
  if (!things.length) return "Nothing here yet";
  return [kept && `${kept} kept`, going && `${going} still going`].filter(Boolean).join(", ");
}

/** The width and height of a picture's cut-out. Pictures of a whole scene have none. */
export const shapeOf = (picture: Picture) =>
  (shapes as unknown as Partial<Record<Picture, [width: number, height: number]>>)[picture] ?? null;

/** The souvenir shown in the window of a month's room. */
export const inWindow = (room: Room) => {
  const all = room.weeks.flat();
  return all.find((t) => t.kind === "souvenir" && shapeOf(t.picture)) ?? null;
};

export type TimeOfDay = "morning" | "afternoon" | "evening" | "night";

/** The part of the day at this hour on the reader's own clock. */
export function timeOfDay(hour: number): TimeOfDay {
  if (hour < 5 || hour >= 21) return "night";
  if (hour < 11) return "morning";
  return hour < 17 ? "afternoon" : "evening";
}
