import { describe, expect, it } from "vitest";
import { kindOf, mix, type Trait } from "@/lib/mix";
import { split } from "@/lib/seen";

const t = (kind: string | null, country: string | null = null): Trait => ({ kind, topic: null, country });
const traitsFor = (kinds: (string | null)[]) => Object.fromEntries(kinds.map((k, i) => [i + 1, t(k)]));

describe("telling stories apart", () => {
  it("names the kind from the headline", () => {
    expect(kindOf("Reading firefighters wrap up toy drive")).toBe("gifts");
    expect(kindOf("Police and Santa deliver gifts to children")).toBe("gifts");
    expect(kindOf("Fire crews rescue horse from ditch")).toBe("animal");
    expect(kindOf("Sutton woman saves choking boy")).toBe("rescue");
    expect(kindOf("A quiet village finds its voice")).toBeNull();
  });
});

describe("spreading similar stories out", () => {
  it("puts other stories between similar ones", () => {
    const traits = traitsFor(["gifts", "gifts", "gifts", "animal", "rescue", "food"]);
    const kinds = mix([1, 2, 3, 4, 5, 6], traits).map((id) => traits[id].kind);
    expect(kinds[0]).toBe("gifts");
    for (let i = 1; i < kinds.length; i++) expect(kinds[i]).not.toBe(kinds[i - 1]);
  });
  it("keeps every story, once", () => {
    const ids = Array.from({ length: 120 }, (_, i) => i + 1);
    const traits = traitsFor(ids.map((i) => (i % 3 ? "gifts" : "animal")));
    expect(mix(ids, traits).toSorted((a, b) => a - b)).toEqual(ids);
  });
  it("leaves a varied list and unknown kinds alone", () => {
    expect(mix([1, 2, 3, 4], traitsFor(["gifts", "animal", "food", "rescue"]))).toEqual([1, 2, 3, 4]);
    expect(mix([3, 1, 2], {})).toEqual([3, 1, 2]);
    expect(mix([], {})).toEqual([]);
  });
  it("never puts two of a very common kind together while others are left", () => {
    const ids = Array.from({ length: 60 }, (_, i) => i + 1);
    const traits = traitsFor(ids.map((i) => (i <= 30 ? "gifts" : i % 2 ? "animal" : "rescue")));
    const kinds = mix(ids, traits).map((id) => traits[id].kind);
    expect(kinds.filter((k, i) => i && k === kinds[i - 1])).toEqual([]);
  });
  it("leaves the order alone when the reader has seen nothing", () => {
    const traits = traitsFor(["gifts", "gifts", "animal"]);
    const nothing = { seen: new Set<number>(), led: [], version: 0 };
    expect(split([1, 2, 3], nothing, traits).fresh).toEqual([1, 2, 3]);
  });
  it("spreads the unseen stories again after some were seen", () => {
    const traits = traitsFor(["gifts", "animal", "gifts", "food", "rescue"]);
    const seen = { seen: new Set([2]), led: [], version: 0 };
    expect(split([1, 2, 3, 4, 5], seen, traits)).toEqual({ fresh: [1, 4, 3, 5], old: [2] });
  });
});
