import { describe, expect, it } from "vitest";
import { mix, type Trait } from "@/lib/mix";
import { split } from "@/lib/seen";
import { fit, tasteOf, type Met } from "@/lib/taste";

const about = (topic: Trait["topic"], country: string | null = "US"): Trait => ({ kind: null, topic, country });
const animals = about("animals_wildlife");
const health = about("health_medicine");
const community = about("community");
const met = (id: number, trait: Trait, opened = false, day = 100): Met => ({ id, about: trait, opened, day });
const many = (from: number, n: number, trait: Trait, opened = false, day = 100) =>
  Array.from({ length: n }, (_, i) => met(from + i, trait, opened, day));
const none = new Set<number>();

describe("what a reader likes", () => {
  it("is unknown until they follow or open something", () => {
    expect(tasteOf([], none, 100)).toBeNull();
    expect(tasteOf(many(1, 50, community), none, 100)).toBeNull();
  });
  it("goes by how often a sort is chosen, not by how common it is", () => {
    const taste = tasteOf([...many(1, 60, community), ...many(61, 4, community, true), ...many(100, 4, animals, true), ...many(110, 4, animals)], none, 100)!;
    expect(fit(taste, animals)).toBeGreaterThan(0.3);
    expect(fit(taste, community)).toBeLessThan(0);
  });
  it("counts a follow more than an open", () => {
    const list = [...many(1, 20, community), ...many(50, 3, animals, true)];
    const opened = tasteOf(list, none, 100)!;
    const follows = tasteOf(list, new Set([50, 51, 52]), 100)!;
    expect(fit(follows, animals)).toBeGreaterThan(fit(opened, animals));
  });
  it("doesn't jump after one story", () => {
    const taste = tasteOf([...many(1, 20, community), met(50, animals, true)], none, 100)!;
    expect(fit(taste, animals)).toBeGreaterThan(0);
    expect(fit(taste, animals)).toBeLessThan(0.15);
  });
  it("lets old choices fade behind new ones", () => {
    const list = [...many(1, 30, community), ...many(50, 5, animals, true, 10), ...many(60, 5, health, true, 100)];
    const taste = tasteOf(list, none, 100)!;
    expect(fit(taste, health)).toBeGreaterThan(fit(taste, animals));
  });
  it("treats sorts it has not met as neutral", () => {
    const taste = tasteOf([...many(1, 20, community), ...many(50, 5, animals, true)], none, 100)!;
    expect(fit(taste, about("science_space", "JP"))).toBe(0);
  });
});

describe("the order it gives", () => {
  const taste = tasteOf([...many(1001, 60, community), ...many(1100, 8, animals, true)], none, 100)!;
  const ids = Array.from({ length: 60 }, (_, i) => i + 1);
  const traits = Object.fromEntries(ids.map((i) => [i, i % 6 ? community : animals]));
  const order = mix(ids, traits, [], (t) => fit(taste, t));
  const isAnimal = (id: number) => traits[id] === animals;

  it("brings liked stories sooner and loses none", () => {
    expect(order.slice(0, 20).filter(isAnimal).length).toBeGreaterThan(mix(ids, traits).slice(0, 20).filter(isAnimal).length);
    expect(order.toSorted((a, b) => a - b)).toEqual(ids);
  });
  it("still shows other things", () => {
    expect(order.slice(0, 20).filter((id) => !isAnimal(id)).length).toBeGreaterThanOrEqual(10);
  });
  it("picks the lead from the newest few, and never the same one twice in a row", () => {
    const history = { seen: new Set<number>(), led: [] as number[], version: 0, taste };
    expect(split(ids, history, traits).fresh[0]).toBe(6);
    expect(split(ids, { ...history, led: [6] }, traits).fresh[0]).not.toBe(6);
  });
  it("changes nothing for seen stories or without a taste", () => {
    const history = { seen: new Set(ids), led: [], version: 0 };
    expect(split(ids, { ...history, taste }, traits).old).toEqual(split(ids, history, traits).old);
  });
});
