import { describe, expect, it } from "vitest";
import { hourName } from "@/lib/present";
import { readPrefs, wantedStories } from "@/lib/push";

describe("notification settings", () => {
  it("starts off, with quiet nights and three a day", () => {
    for (const nothing of [null, "", "{", "null", "[]"]) {
      expect(readPrefs(nothing)).toMatchObject({ on: false, quiet: [22, 8], most: 3, muted: [], asked: false });
    }
  });
  it("replaces values that make no sense", () => {
    const odd = JSON.stringify({ on: "yes", quiet: [22, 24], most: 99, muted: [1, "2", null], asked: 1, saved: 5 });
    expect(readPrefs(odd)).toEqual({ on: false, quiet: [22, 8], most: 3, muted: [1], asked: false, saved: "" });
    expect(readPrefs(JSON.stringify({ on: true, quiet: [0, 0], most: 5 }))).toMatchObject({ on: true, quiet: [0, 0], most: 5 });
  });
  it("leaves muted stories out and stays within the database's limit", () => {
    expect(wantedStories([3, 2, 1], [2])).toEqual([3, 1]);
    expect(wantedStories(Array.from({ length: 300 }, (_, i) => i), [])).toHaveLength(200);
  });
  it("names an hour the local way", () => {
    expect(hourName(22, "en-US").replace(/\s/g, " ")).toBe("10 PM");
    expect(hourName(8, "en-GB")).toBe("08:00");
  });
});
