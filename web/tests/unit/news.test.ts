import { describe, expect, it } from "vitest";
import { takeIn, unreadOf } from "@/lib/news";
import type { News } from "@/lib/stories";

const update = (id: number, story: number): News => ({ id, story, title: "", text: "", at: "2026-12-23T00:00:00Z", picture: "dove" });

describe("what is new in followed stories", () => {
  const first = takeIn({ known: [], seen: [] }, [1, 2], [update(5, 1)]);
  it("leaves out what had happened before the follow", () => {
    expect(unreadOf(first, [update(5, 1)]).size).toBe(0);
  });
  it("is every later update, also one with a lower number", () => {
    const list = [update(7, 2), update(5, 1), update(4, 1)];
    expect([...unreadOf(takeIn(first, [1, 2], list), list)]).toEqual([7, 4]);
  });
  it("starts over for a story that is followed again", () => {
    const gone = takeIn(first, [2], []);
    const list = [update(6, 1)];
    expect(unreadOf(takeIn(gone, [1, 2], list), list).size).toBe(0);
  });
});
