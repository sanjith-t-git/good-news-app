import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dayName, nextMonth, roomsOf, shapeOf, shelfName, tally, timeOfDay, treesOf, weekOf, type Thing } from "@/lib/house";
import { PICTURES } from "@/lib/present";

const thing = (story: number, day: string, kind: Thing["kind"] = "keepsake"): Thing => ({
  story,
  title: `Story ${story}`,
  country: "US",
  picture: "dog",
  kind,
  day,
});

describe("rooms", () => {
  it("gives a new reader this month's empty room", () => {
    expect(roomsOf([], "2027-06-27")).toEqual([{ key: "2027-06", weeks: [[], [], [], []] }]);
  });
  it("has a room for every month since the first thing, also across a new year", () => {
    expect(roomsOf([], "2027-02-10", "2026-12-05")).toHaveLength(3); // an emptied month keeps its room
    const rooms = roomsOf([thing(1, "2026-11-30"), thing(2, "2027-02-01")], "2027-02-10");
    expect(rooms.map((r) => r.key)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(rooms.map((r) => r.weeks.flat().length)).toEqual([1, 0, 0, 1]);
  });
  it("has a tree for every year, the earlier ones first", () => {
    const trees = treesOf(roomsOf([thing(1, "2026-11-30")], "2028-01-01"));
    expect([...trees].map(([year, rooms]) => [year, rooms.length])).toEqual([["2026", 2], ["2027", 12], ["2028", 1]]);
    expect(treesOf(roomsOf([], "2027-06-27")).size).toBe(1);
  });
  it("puts each day on its shelf, earliest first", () => {
    const [room] = roomsOf([thing(1, "2027-06-14"), thing(2, "2027-06-08"), thing(3, "2027-06-30")], "2027-06-30");
    expect(room.weeks.map((w) => w.map((t) => t.story))).toEqual([[], [2, 1], [], [3]]);
  });
  it("has four shelves in every month", () => {
    expect(["01", "07", "08", "21", "22", "29", "31"].map((d) => weekOf(`2027-01-${d}`))).toEqual([0, 0, 1, 2, 3, 3, 3]);
  });
});

describe("names", () => {
  it("ends the last shelf with the month", () => {
    expect(shelfName("2027-06", 1)).toBe("Jun 8–14");
    expect(shelfName("2027-02", 3)).toBe("Feb 22–28");
    expect(shelfName("2028-02", 3)).toBe("Feb 22–29");
    expect(shelfName("2027-12", 3)).toBe("Dec 22–31");
  });
  it("names days and the month after December", () => {
    expect(dayName("2027-06-08")).toBe("June 8");
    expect(nextMonth("2027-12")).toBe("2028-01");
  });
  it("counts what is kept and what is still going", () => {
    expect(tally([])).toBe("Nothing here yet");
    expect(tally([thing(1, "2027-06-08")])).toBe("1 kept");
    expect(tally([thing(1, "2027-06-08"), thing(2, "2027-06-08", "parcel")])).toBe("1 kept, 1 still going");
  });
});

it("has a cut-out file for every picture that has a shape", () => {
  for (const p of PICTURES) {
    expect(existsSync(new URL(`../../public/souvenirs/${p}.svg`, import.meta.url)), p).toBe(shapeOf(p) !== null);
  }
});

describe("the time of day", () => {
  it("follows the reader's clock around midnight and at each change", () => {
    const at = (hours: number[]) => hours.map(timeOfDay);
    expect(at([0, 4, 5, 10])).toEqual(["night", "night", "morning", "morning"]);
    expect(at([11, 16, 17, 20, 21, 23])).toEqual(["afternoon", "afternoon", "evening", "evening", "night", "night"]);
  });
});
