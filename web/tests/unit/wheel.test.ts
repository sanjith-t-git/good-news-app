import { describe, expect, it } from "vitest";
import { nextStep, type Push } from "@/lib/wheel";

/** One push of the fingers and the coasting after it. */
const push = (way = 1, coast = 60) => [3, 9, 20, 34, 42, 40, ...Array.from({ length: coast }, (_, i) => 38 * 0.93 ** i)].map((n) => n * way);

function count(steps: number[]) {
  let last: Push | null = null;
  return steps.filter((by) => {
    const { push, fresh } = nextStep(last, by);
    last = push;
    return fresh;
  }).length;
}

describe("pushes on a trackpad", () => {
  it("counts one push once, however long it coasts", () => {
    expect(count(push())).toBe(1);
    expect(count(push(1, 120))).toBe(1);
  });
  it("counts the next push while the last one is still coasting", () => {
    expect(count([...push(1, 14), ...push(1, 14), ...push()])).toBe(3);
    expect(count([...push(1, 5), ...push(1, 5), ...push(1, 5)])).toBe(3);
  });
  it("counts a push the other way at once", () => {
    expect(count([...push(1, 3), ...push(-1)])).toBe(2);
  });
  it("does not take an uneven push for two", () => {
    expect(count([4, 10, 8, 12, 11, 15, 12, 14, 10, 12, 8, 9, 7, 5, 4, 3, 2, 1])).toBe(1);
  });
});
