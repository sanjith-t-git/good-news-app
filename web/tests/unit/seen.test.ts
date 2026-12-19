import { describe, expect, it } from "vitest";
import { layOut, split, type History } from "@/lib/seen";
import type { Card, Feed } from "@/lib/stories";

const past = (seen: number[], led: number[] = []): History => ({ seen: new Set(seen), led, version: 0 });

describe("a reader's order", () => {
  it("is the list's own order on a first visit", () => {
    expect(split([3, 1, 2], null)).toEqual({ fresh: [3, 1, 2], old: [] });
    expect(split([3, 1, 2], past([]))).toEqual({ fresh: [3, 1, 2], old: [] });
  });
  it("puts seen stories after unseen ones", () => {
    expect(split([1, 2, 3, 4], past([1, 3]))).toEqual({ fresh: [2, 4], old: [1, 3] });
  });
  it("puts another unseen story on top each time", () => {
    expect(split([1, 2, 3], past([], [1])).fresh).toEqual([2, 1, 3]);
    expect(split([1, 2, 3], past([], [1, 2])).fresh).toEqual([3, 1, 2]);
    expect(split([1, 2, 3], past([], [2, 3, 1])).fresh).toEqual([2, 1, 3]);
  });
});

describe("laying out cards", () => {
  const card = (id: number) => ({ id }) as Card;
  const feed: Feed = { cards: [card(1), card(2)], order: [1, 2, 3, 4], traits: {}, total: 4, newest: 4, now: 0 };
  const ids = (cards: Card[]) => cards.map((c) => c.id);

  it("stops at the first card that still has to be fetched", () => {
    const got = layOut(feed, {}, past([1]), 3);
    expect(ids(got.fresh)).toEqual([2]);
    expect(got).toMatchObject({ missing: [3, 4], reached: false, more: true });
  });
  it("shows the break once every unseen story is there", () => {
    const got = layOut(feed, { 3: card(3), 4: null }, past([1]), 4);
    expect(ids(got.fresh)).toEqual([2, 3]);
    expect(ids(got.old)).toEqual([1]);
    expect(got).toMatchObject({ missing: [], reached: true, more: false });
  });
  it("starts with the break when everything has been seen", () => {
    const got = layOut(feed, {}, past([1, 2, 3, 4]), 2);
    expect(got).toMatchObject({ fresh: [], reached: true });
    expect(ids(got.old)).toEqual([1, 2]);
  });
});
