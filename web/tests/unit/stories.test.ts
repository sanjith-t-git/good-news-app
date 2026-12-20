import { describe, expect, it } from "vitest";
import { arrange, belongs, type Story } from "@/lib/stories";

const story = (id: number, at: string, score: number | null): Story => ({
  id,
  title: `Story ${id}`,
  description: null,
  category: null,
  country: null,
  region: null,
  status: "new",
  complete: null,
  watch_for: null,
  follower_count: 0,
  first_seen_at: at,
  last_update_at: at,
  articles: [
    { id, url: "https://a.org", title: "", outlet: "a.org", description: null, published_at: at, feel_good_score: score },
  ],
});

describe("which stories show", () => {
  it("asks older stories for a high feel-good score", () => {
    expect(belongs(story(1, "2026-12-18T12:00:00Z", 0.9))).toBe(true);
    expect(belongs(story(1, "2026-12-18T12:00:00Z", 0.4))).toBe(false);
    expect(belongs(story(1, "2026-12-18T12:00:00Z", null))).toBe(false);
  });
  it("trusts everything saved since the pipeline began screening", () => {
    expect(belongs(story(1, "2026-12-19T00:30:00Z", 0.2))).toBe(true);
  });
  it("never shows a story without an article", () => {
    expect(belongs({ ...story(1, "2026-12-19T00:30:00Z", 0.9), articles: [] })).toBe(false);
  });
});

describe("order", () => {
  it("leads with the warmest recent story, then newest first", () => {
    const list = [
      story(1, "2026-12-19T01:00:00Z", 0.86),
      story(2, "2026-12-19T03:00:00Z", 0.88),
      story(3, "2026-12-19T02:00:00Z", 0.99),
    ];
    expect(arrange(list).map((s) => s.id)).toEqual([3, 2, 1]);
  });
  it("handles an empty list", () => {
    expect(arrange([])).toEqual([]);
  });
});
