import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MOVES } from "@/lib/living";
import { ANIMALS } from "@/lib/moves/animals";
import { EVERYDAY } from "@/lib/moves/everyday";
import { FRIENDS } from "@/lib/moves/friends";
import { NATURE } from "@/lib/moves/nature";
import { PLACES } from "@/lib/moves/places";
import { TABLE } from "@/lib/moves/table";
import { THINGS } from "@/lib/moves/things";
import { VEHICLES } from "@/lib/moves/vehicles";
import { PICTURES } from "@/lib/present";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
});
const { ACORN_CHANCE, lookForAcorn } = await import("@/lib/acorns");

describe("the hidden acorn", () => {
  beforeEach(() => kept.clear());
  const FOUND = 0;
  const NOT = 0.5;

  it("falls for about one try in a hundred", () => {
    expect(ACORN_CHANCE).toBe(0.01);
    expect(lookForAcorn(1, 0.0099, "2026-12-22")).toBe(1);
    kept.clear();
    expect(lookForAcorn(1, 0.01, "2026-12-22")).toBe(0);
  });
  it("gives each story one try a day", () => {
    expect(lookForAcorn(1, NOT, "2026-12-22")).toBe(0);
    expect(lookForAcorn(1, FOUND, "2026-12-22")).toBe(0);
    expect(lookForAcorn(2, FOUND, "2026-12-22")).toBe(1);
  });
  it("gives one acorn a day, and counts them", () => {
    expect(lookForAcorn(1, FOUND, "2026-12-22")).toBe(1);
    expect(lookForAcorn(2, FOUND, "2026-12-22")).toBe(0);
    expect(lookForAcorn(2, FOUND, "2026-12-23")).toBe(2);
  });
});

// The first five are written out here. For the others, every plain word in quotes in a picture's moves
// is the name of a part, except these.
const NOT_PARTS = ["none", "linear", "string", "fold", "leaf"];
function partsAsked(): Record<string, string[]> {
  const asked: Record<string, string[]> = {
    turtle: ["turtle", "head", "flippers", "sea"],
    bee: ["bee", "wings", "flower", "trail"],
    train: ["wagon", "engine", "wheel", "smoke", "track"],
    snowglobe: ["globe", "flakes", "base"],
    cat: ["ears", "collar", "tail", "yarn", "ball"],
  };
  for (const [name, moves] of Object.entries({ ...ANIMALS, ...FRIENDS, ...EVERYDAY, ...VEHICLES, ...NATURE, ...TABLE, ...PLACES, ...THINGS })) {
    const words = [...`${moves.quiet} ${moves.tap}`.matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
    asked[name] = [...new Set(words)].filter((w) => !NOT_PARTS.includes(w));
  }
  return asked;
}

describe("the moves", () => {
  it("has some for every picture", () => {
    expect(PICTURES.filter((p) => !MOVES[p])).toEqual([]);
    expect(Object.keys(MOVES).length).toBe(PICTURES.length);
  });

  // A part that isn't there is skipped without a word, so a wrong name would only show as a picture that stands still.
  it.each(Object.entries(partsAsked()))("asks %s only for parts that are drawn", (name, wanted) => {
    const svg = readFileSync(`public/art/${name}.svg`, "utf8");
    const drawn = new Set([...svg.matchAll(/data-part="([^"]+)"/g)].map((m) => m[1]));
    expect(wanted.filter((part) => !drawn.has(part))).toEqual([]);
  });
});
