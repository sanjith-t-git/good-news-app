import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  asPlace,
  asTopic,
  blurb,
  feedHref,
  followers,
  pictureFor,
  PICTURES,
  placeName,
  safeUrl,
  timeAgo,
  TOPIC_CHIPS,
} from "@/lib/present";
import { STORY_CATEGORIES, WORLD_REGIONS } from "@/lib/taxonomy";

describe("topics and places", () => {
  it("has a chip for every topic", () => {
    expect(TOPIC_CHIPS.map((c) => c.slug).sort()).toEqual(STORY_CATEGORIES.map((c) => c.slug).sort());
  });
  it("ignores filters it doesn't know", () => {
    expect(asTopic("community")).toBe("community");
    expect(asTopic("sports")).toBeUndefined();
    expect(asPlace("asia")).toBe("asia");
    expect(asPlace("KE")).toBe("KE");
    expect(asPlace("QQ")).toBeUndefined();
    expect(asPlace(["asia"])).toBeUndefined();
  });
  it("builds short addresses", () => {
    expect(feedHref({})).toBe("/");
    expect(feedHref({ topic: "education", place: "asia" })).toBe(
      "/?topic=education&place=asia",
    );
  });
  it("names a country, or the world when there is none", () => {
    expect(placeName("KE")).toEqual({ name: "Kenya", flag: "🇰🇪" });
    expect(placeName(null)).toEqual({ name: "World", flag: null });
    expect(placeName("zz1").flag).toBeNull();
  });
});

describe("pictures", () => {
  it("has a landscape for every region, and the world", () => {
    expect(readdirSync("public/places").sort()).toEqual(
      ["world", ...WORLD_REGIONS.map((r) => r.slug)].map((p) => `${p}.svg`).sort(),
    );
  });

  const pick = (title: string, category: Parameters<typeof pictureFor>[0]["category"] = null, id = 4) =>
    pictureFor({ id, title, category });

  it("has one file for every picture and no spare files", () => {
    expect(readdirSync("public/art").sort()).toEqual(PICTURES.map((p) => `${p}.svg`).sort());
    expect(existsSync("public/art/turtle.svg")).toBe(true);
  });
  it("matches the subject before the topic", () => {
    expect(pick("Sea turtles return", "animals_wildlife")).toBe("turtle");
    expect(pick("Shelter dog finds a home", "animals_wildlife")).toBe("dog");
    expect(pick("Volunteers hand out 600 gifts to children", "education")).toBe("gifts");
    expect(pick("Third graders collect donations for Humane Society")).toBe("pets");
    expect(pick("Sanctuary gives animals a new start")).toBe("farm");
    expect(pick("Officers hand out stuffed animals")).toBe("teddy");
  });
  it("matches whole words only", () => {
    expect(pick("Beer festival raises money", "science_space")).not.toBe("bee");
    expect(pick("School gets grapes", "animals_wildlife")).toBe("farm");
  });
  it("varies the picture for common subjects", () => {
    const seen = new Set([0, 1, 2].map((id) => pick("New housing opens", "community", id)));
    expect(seen.size).toBe(3);
  });
  it("always has a picture, and keeps it", () => {
    for (const c of STORY_CATEGORIES) for (const id of [1, 2]) expect(PICTURES).toContain(pick("x", c.slug, id));
    expect(pick("x")).toBe("forest");
  });
});

describe("text", () => {
  it("drops the dateline and ends at a sentence", () => {
    const long = "WINONA, Minn. (WXOW) – It has been one week since the shelter opened its doors. " + "More ".repeat(40);
    expect(blurb(long)).toBe("It has been one week since the shelter opened its doors.");
  });
  it("cuts between words when no sentence fits", () => {
    const cut = blurb("word ".repeat(60))!;
    expect(cut.endsWith("word…")).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(161);
  });
  it("skips empty or tiny previews", () => {
    expect(blurb("They brought more than 140 toys to the annual charity drive. They also gave cards to s...")).toBe(
      "They brought more than 140 toys to the annual charity drive.",
    );
    expect(blurb(null)).toBeNull();
    expect(blurb("Read more")).toBeNull();
  });
  it("says how long ago", () => {
    const now = Date.parse("2026-12-18T12:00:00Z");
    expect(timeAgo("2026-12-18T09:30:00Z", now)).toBe("2 hours ago");
    expect(timeAgo("2026-12-17T11:00:00Z", now)).toBe("1 day ago");
    expect(timeAgo("2026-12-18T11:59:40Z", now)).toBe("just now");
    expect(timeAgo(null, now)).toBe("");
  });
  it("hides a follower count of zero", () => {
    expect(followers(0)).toBeNull();
    expect(followers(1)).toBe("1 person is following");
    expect(followers(2184)).toBe("2,184 people are following");
  });
  it("only links to web pages", () => {
    expect(safeUrl("https://a.org/x")).toBe("https://a.org/x");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
  });
});
