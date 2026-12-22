import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTINENTS, continentOf, leafWith, leavesOf, linesOf, lookOf, newsOf, nth, sheetWith, tallyOf, totalOf, type Stamp } from "@/lib/passport";
import { placeName } from "@/lib/present";
import { together } from "@/lib/stamps";

const stamp = (country: string, at = 0, story = 1): Stamp => ({ country, story, at });
const page = (key: string) => CONTINENTS.find((c) => c.key === key)!;

describe("the pages", () => {
  it("have every country of the world once", () => {
    const counts = Object.fromEntries(CONTINENTS.map((c) => [c.key, c.countries.length]));
    expect(counts).toEqual({ africa: 54, asia: 48, europe: 44, "north-america": 23, "south-america": 12, oceania: 14, antarctica: 0 });
    const all = CONTINENTS.flatMap((c) => [...c.countries, ...c.also]);
    expect(new Set(all).size).toBe(all.length);
    for (const code of all) expect(placeName(code).name, code).not.toBe("World");
  });

  it("have room for every place the pipeline can send", () => {
    const python = readFileSync(new URL("../../../pipeline/fetch/countries.py", import.meta.url), "utf8");
    const codes = [...python.split("ISO_REGION")[1].matchAll(/^ {4}"([A-Z]{2})":/gm)].map((m) => m[1]);
    expect(codes.length).toBeGreaterThan(200);
    const gone = ["AN", "CS"]; // the Netherlands Antilles, and Serbia and Montenegro
    expect(codes.filter((c) => !continentOf(c) && !gone.includes(c))).toEqual([]);
  });

  it("hold four stamps to a sheet, in the order they were earned", () => {
    const five = ["KE", "GH", "EG", "ML", "TD"].map((c, i) => stamp(c, 10 - i));
    const leaves = leavesOf([...five, stamp("JP")]);
    const africa = leaves[0];
    expect(africa.sheets.map((l) => l.stamps.map((s) => s.country))).toEqual([["TD", "ML", "EG", "GH"], ["KE"]]);
    expect(africa.sheets.map((l) => l.empty)).toEqual([0, 3]);
    expect(leafWith(leaves, "KE")).toBe("africa");
    expect([sheetWith(africa, "TD"), sheetWith(africa, "KE"), sheetWith(africa, "JP")]).toEqual([0, 1, -1]);
    expect(leaves.map((l) => l.key)).toEqual(["africa", "asia", "europe", "north-america", "south-america", "oceania"]);
  });

  it("show Antarctica only once a story came from there, and no free places on a full page", () => {
    expect(leavesOf([]).some((l) => l.key === "antarctica")).toBe(false);
    expect(leavesOf([stamp("AQ")]).at(-1)).toMatchObject({ key: "antarctica", sheets: [{ empty: 0 }] });
    const south = leavesOf(page("south-america").countries.map((c) => stamp(c))).find((l) => l.key === "south-america")!;
    expect(south.sheets.map((l) => l.empty)).toEqual([0, 0, 0]);
  });
});

describe("the words", () => {
  it("count countries, and name other places apart", () => {
    expect(tallyOf(page("africa"), [stamp("KE")])).toBe("1 of 54 countries");
    expect(tallyOf(page("asia"), [stamp("JP"), stamp("HK")])).toBe("1 of 48 countries and 1 more place");
    expect(tallyOf(page("antarctica"), [stamp("AQ")])).toBe("1 place");
    expect(totalOf([stamp("KE")])).toBe("1 country on 1 continent");
    expect(totalOf([stamp("KE"), stamp("GH"), stamp("PR"), stamp("GL")])).toBe("2 countries and 2 more places on 2 continents");
  });

  it("say what a new stamp means", () => {
    const [ke, gh, jp] = [stamp("KE"), stamp("GH"), stamp("JP")];
    expect(newsOf(ke, [ke])).toBe("Your very first stamp.");
    expect(newsOf(gh, [ke, gh])).toBe("Your 2nd stamp, and your 2nd from Africa.");
    expect(newsOf(jp, [ke, gh, jp])).toBe("Your 3rd stamp, and your first from Asia.");
    expect([1, 2, 3, 4, 11, 12, 13, 21, 102, 111].map(nth)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "102nd", "111th"]);
  });

  it("break long names evenly", () => {
    expect(linesOf("Kenya")).toEqual(["Kenya"]);
    expect(linesOf("Central African Republic")).toEqual(["Central African", "Republic"]);
    expect(linesOf("Liechtenstein")).toEqual(["Liechtenstein"]);
  });
});

it("gives a country the same stamp every time, and the shapes all get used", () => {
  expect(lookOf("KE")).toEqual(lookOf("KE"));
  const looks = CONTINENTS.flatMap((c) => c.countries).map(lookOf);
  for (const what of ["shape", "ink"] as const) {
    const uses = Object.values(Object.groupBy(looks, (l) => l[what])).map((l) => l!.length);
    expect(uses).toHaveLength(4);
    expect(Math.min(...uses)).toBeGreaterThan(30);
  }
});

it("keeps the earliest stamp of each country when devices are put together", () => {
  const here = [stamp("KE", 5, 1), stamp("JP", 2, 2)];
  const there = [stamp("KE", 3, 9), stamp("GH", 4, 3), stamp("JP", 8, 8)];
  expect(together(here, there)).toEqual([stamp("JP", 2, 2), stamp("KE", 3, 9), stamp("GH", 4, 3)]);
  expect(together(there, here)).toEqual(together(here, there));
});
