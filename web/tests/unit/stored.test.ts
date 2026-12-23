import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NEEDED, OPTIONAL } from "@/lib/stored";

const code = ["lib", "components", "app"]
  .flatMap((dir) => readdirSync(dir, { recursive: true, encoding: "utf8" }).map((f) => `${dir}/${f}`))
  .filter((f) => /\.tsx?$/.test(f) && f !== "lib/stored.ts")
  .map((f) => readFileSync(f, "utf8"))
  .join("\n");

describe("the cookies page", () => {
  it("names everything that is stored in the browser, and nothing else", () => {
    const used = new Set([...code.matchAll(/["'`](goody\.[a-z.]+)/g)].map((m) => m[1]));
    used.delete("goody.sync"); // the name of a lock between tabs, which stores nothing
    expect([...NEEDED, ...OPTIONAL].flatMap((s) => s.names).sort()).toEqual([...used].sort());
  });
  it("is right that there are no cookies", () => {
    expect(code).not.toMatch(/document\.cookie|cookies\(\)|cookieStore|indexedDB/);
  });
});
