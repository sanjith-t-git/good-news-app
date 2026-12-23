import { describe, expect, it } from "vitest";
import { asksFirst, siteDay, sourceOf, visitOn } from "@/lib/count";
import { ceiling, share } from "@/lib/numbers";
import { withYou } from "@/lib/present";

describe("counting a visit", () => {
  it("says how long ago the first and the last one were, once a day", () => {
    const first = visitOn("2026-12-22", null)!;
    expect(first).toMatchObject({ age: 0, gap: 0 });
    expect(visitOn("2026-12-22", first.next)).toBeNull();
    const second = visitOn("2026-12-25", { ...first.next, used: ["jar"] })!;
    expect(second).toEqual({ age: 3, gap: 3, next: { first: "2026-12-22", last: "2026-12-25", used: [] } });
    expect(visitOn("2027-01-01", second.next)).toMatchObject({ age: 10, gap: 7 });
  });
  it("starts over from something unreadable, and waits out a clock turned back", () => {
    expect(visitOn("2026-12-22", { first: "x" })).toMatchObject({ age: 0, gap: 0 });
    expect(visitOn("2026-12-20", { first: "2026-12-21", last: "2026-12-22" })).toBeNull();
  });
  it("uses the day where Goody is run from", () => {
    expect(siteDay(new Date("2026-12-22T05:30:00Z"))).toBe("2026-12-21");
    expect(siteDay(new Date("2026-12-22T06:30:00Z"))).toBe("2026-12-22");
  });
  it("knows where a visit came from", () => {
    const from = (address: string, referrer = "") => sourceOf(new URL(address, "https://goody.example"), referrer);
    expect(from("/?from=Reddit", "https://www.google.com/")).toBe("reddit");
    expect(from("/", "https://www.reddit.com/r/x?secret=1")).toBe("reddit.com");
    expect(from("/?from=<b>")).toBeUndefined();
    expect(from("/", "https://goody.example/reels")).toBeUndefined();
    expect(from("/")).toBeUndefined();
  });
});

describe("numbers in words", () => {
  it("tells a follower about the others", () => {
    expect([0, 1, 1200].map(withYou)).toEqual([
      "You're the first to follow this",
      "You and 1 other person follow this",
      "You and 1,200 others follow this",
    ]);
  });
  it("gives shares and round scales", () => {
    expect(share({ of: 0, came: 0 })).toBeNull();
    expect(share({ of: 8, came: 3 })).toBe("38%");
    expect([0, 4, 5, 11, 41, 99, 100, 230].map(ceiling)).toEqual([4, 4, 5, 20, 50, 100, 100, 400]);
  });
});

describe("where counting needs a yes first", () => {
  it("goes by the clock of the device", () => {
    for (const zone of ["Europe/Berlin", "Europe/Paris", "Atlantic/Canary", "Asia/Nicosia", "Atlantic/Reykjavik"]) expect(asksFirst(zone)).toBe(true);
    for (const zone of ["Europe/London", "America/Chicago", "Asia/Tokyo", "Africa/Nairobi", "UTC", ""]) expect(asksFirst(zone)).toBe(false);
  });
});
