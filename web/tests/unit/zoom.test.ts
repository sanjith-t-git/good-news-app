import { describe, expect, it } from "vitest";
import { glide } from "@/components/house/zoom";

const steps = (path: (t: number) => number) => Array.from({ length: 101 }, (_, i) => path(i / 100));

describe("the way of the camera", () => {
  it.each([[0, 1, 0], [1, 0, 0], [0.3, 1, 1.4], [0.6, 0, -9], [0.4, 1, 50], [0.4, 1, -3]])("from %f to %f at %f never turns back", (from, to, speed) => {
    const all = steps(glide(from, to, speed));
    expect(all[0]).toBeCloseTo(from);
    expect(all[100]).toBeCloseTo(to);
    const signs = all.slice(1).map((v, i) => (v - all[i]) * Math.sign(to - from));
    expect(Math.min(...signs)).toBeGreaterThan(-1e-6);
  });
  it("sets off and stops gently, or goes on as fast as the fingers were", () => {
    const calm = steps(glide(0, 1));
    expect(calm[5]).toBeLessThan(0.01);
    expect(calm[95]).toBeGreaterThan(0.99);
    expect(steps(glide(0, 1, 2))[1]).toBeCloseTo(0.02, 3);
  });
});
