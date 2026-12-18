import { describe, expect, it } from "vitest";
import {
  PREDICTION_PROBABILITIES,
  STORY_CATEGORIES,
  WORLD_REGIONS,
} from "@/lib/taxonomy";

describe("taxonomy", () => {
  it("has the ten categories and seven regions", () => {
    expect(STORY_CATEGORIES).toHaveLength(10);
    expect(WORLD_REGIONS).toHaveLength(7);
  });

  it("uses unique, lowercase slugs", () => {
    for (const list of [STORY_CATEGORIES, WORLD_REGIONS]) {
      const slugs = list.map((item) => item.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
      for (const slug of slugs) expect(slug).toMatch(/^[a-z_]+$/);
    }
  });

  it("offers confidence steps above a coin flip, in order", () => {
    expect([...PREDICTION_PROBABILITIES].sort()).toEqual([...PREDICTION_PROBABILITIES]);
    for (const p of PREDICTION_PROBABILITIES) {
      expect(p).toBeGreaterThan(0.5);
      expect(p).toBeLessThan(1);
    }
  });
});
