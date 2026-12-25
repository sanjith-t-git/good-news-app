import { describe, expect, it } from "vitest";
import { arrange, belongs, cardText, newsTime, sortBy, sparing, type Story } from "@/lib/stories";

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
  device_follower_count: 0,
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

describe("the outlets' own words", () => {
  const long = `The clinic opened its doors to patients on Monday. ${"It has more to tell. ".repeat(20)}`;
  const told = (context: string | null) => {
    const s = story(1, "2026-12-19T00:30:00Z", 0.9);
    return sparing({ ...s, context, description: long, articles: [{ ...s.articles[0], description: long }] });
  };
  it("are cut to one sentence", () => {
    const s = told(null);
    expect([s.description, s.articles[0].description]).toEqual(Array(2).fill("The clinic opened its doors to patients on Monday."));
  });
  it("are left out when Goody tells the story itself", () => {
    const s = told("A clinic opened after two years of work.");
    expect([s.description, s.articles[0].description]).toEqual([null, null]);
  });
});

describe("the line under a card's headline", () => {
  const ours = "A clinic opened in Leeds after two years of work. It has room for 40 people.\n\nMore is planned.";
  const line = (description: string | null, article: string | null, context: string | null) =>
    cardText({ title: "Clinic opens", description, context, articles: [{ description: article }] });
  const outlet = "The clinic opened its doors to patients on Monday.";
  it("is the outlet's first sentence", () => {
    expect(line(outlet, null, ours)).toBe(outlet);
    expect(line(null, outlet, ours)).toBe(outlet);
  });
  it("is our own first sentence when the outlet has none, or only part of one", () => {
    const first = "A clinic opened in Leeds after two years of work.";
    expect(line(null, null, ours)).toBe(first);
    expect(line("The clinic, which took two years to build, opened its...", null, ours)).toBe(first);
  });
  it("stays empty without either", () => {
    expect(line(null, null, null)).toBeNull();
  });
});

describe("the time of a story", () => {
  const article = (id: number, published_at: string | null) => ({ ...story(id, "", 0.9).articles[0], published_at });
  const saved = "2026-12-23T02:30:00Z";
  const articles = [article(1, "2026-12-22T21:16:00Z"), article(2, "2026-12-22T18:40:00-05:00"), article(3, null)];
  it("is when the first article came out, not when it was saved", () => {
    expect(newsTime({ last_update_at: saved, articles })).toBe("2026-12-22T21:16:00Z");
    expect(newsTime({ last_update_at: saved, articles, story_updates: [] })).toBe("2026-12-22T21:16:00Z");
  });
  it("is that of the latest update once there is one", () => {
    const story_updates = [
      { article_ids: [2, 3], created_at: "2026-12-23T02:00:00Z" },
      { article_ids: [1], created_at: "2026-12-22T23:00:00Z" },
    ];
    expect(newsTime({ last_update_at: saved, articles, story_updates })).toBe("2026-12-22T18:40:00-05:00");
  });
  it("falls back to when it was saved", () => {
    expect(newsTime({ last_update_at: saved, articles: [article(1, null)] })).toBe(saved);
  });
});

describe("an order the reader asked for", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");
  const told = (id: number, at: string, followers = 0, outlets = 1) => ({
    ...story(id, "2026-12-25T11:00:00Z", 0.9),
    follower_count: followers,
    articles: Array.from({ length: outlets }, (_, i) => ({ ...story(id, "", 0.9).articles[0], outlet: `${i}.example`, published_at: at })),
  });
  const ids = (sort: "latest" | "trending", list: ReturnType<typeof told>[]) => sortBy(sort, list, now).map((s) => s.id);
  it("latest goes by when the news came out, not by when it was saved or who follows", () => {
    expect(ids("latest", [told(1, "2026-12-23T00:00:00Z", 9), told(2, "2026-12-25T06:00:00Z"), told(3, "2026-12-24T00:00:00Z")])).toEqual([2, 3, 1]);
  });
  it("trending goes by followers, then outlets, and old favorites make way", () => {
    const day = "2026-12-24T00:00:00Z";
    expect(ids("trending", [told(1, day), told(2, day, 0, 3), told(3, day, 2), told(4, day, 1)])).toEqual([3, 4, 2, 1]);
    expect(ids("trending", [told(1, "2026-11-20T00:00:00Z", 50), told(2, day)])).toEqual([2, 1]);
  });
  it("a story dated in the future is not ahead for ever", () => {
    expect(ids("latest", [told(5, "2027-03-01T00:00:00Z"), told(6, "2026-12-25T12:00:00Z")])).toEqual([6, 5]);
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
  it("gives every other place to stories with something still to happen", () => {
    const at = (hour: number) => `2026-12-19T${String(hour).padStart(2, "0")}:00:00Z`;
    const list = Array.from({ length: 8 }, (_, i) => ({
      ...story(i + 1, at(20 - i), 0.9),
      complete: i >= 5 ? false : i % 2 ? true : null,
    }));
    expect(arrange(list).map((s) => s.id)).toEqual([6, 1, 7, 2, 8, 3, 4, 5]);
  });
  it("puts a story several outlets follow ahead of a newer drive", () => {
    const open = { complete: false };
    const cub = { ...story(1, "2026-12-18T22:00:00Z", 0.9), ...open, title: "Bear cub waits for rescue" };
    cub.articles = ["a.org", "b.org", "c.org"].map((outlet, id) => ({ ...cub.articles[0], id, outlet }));
    const drive = { ...story(2, "2026-12-19T22:00:00Z", 0.9), ...open, title: "Toy drive needs gifts" };
    expect(arrange([drive, cub]).map((s) => s.id)).toEqual([1, 2]);
  });
  it("stops holding a place for an open story nobody has written about for two weeks", () => {
    const old = { ...story(1, "2026-12-01T00:00:00Z", 0.88), complete: false };
    const list = [old, story(2, "2026-12-19T02:00:00Z", 0.9), story(3, "2026-12-19T01:00:00Z", 0.9)];
    expect(arrange(list).map((s) => s.id)).toEqual([2, 3, 1]);
  });
  it("handles an empty list", () => {
    expect(arrange([])).toEqual([]);
  });
});
