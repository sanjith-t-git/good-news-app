import { describe, expect, it } from "vitest";
import { ENOUGH, give, squeeze } from "@/lib/pull";

describe("pulling a list down", () => {
  it("gives less the further it is pulled, and ignores pushing up", () => {
    expect(give(-40)).toBe(0);
    expect(give(40)).toBeGreaterThan(25);
    expect(give(200) - give(160)).toBeLessThan(give(40));
    expect(give(2000)).toBeLessThanOrEqual(150);
  });
  it("needs a real pull to refresh, but not a long one", () => {
    expect(give(60)).toBeLessThan(ENOUGH);
    expect(give(130)).toBeGreaterThan(ENOUGH);
  });
  it("squashes the acorn, then stretches it", () => {
    expect(squeeze(5).x).toBeGreaterThan(squeeze(5).y);
    expect(squeeze(ENOUGH)).toEqual({ x: 1, y: 1 });
    expect(squeeze(130).y).toBeGreaterThan(squeeze(130).x);
  });
});
