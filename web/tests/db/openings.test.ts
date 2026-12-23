import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { blurb } from "@/lib/present";
import { freshDatabase } from "./harness";

let db: PGlite;
beforeAll(async () => {
  db = await freshDatabase();
});
afterAll(() => db.close());

const opening = async (text: string | null, title = "") =>
  (await db.query<{ o: string | null }>(`select public.first_sentence($1, $2) as o`, [text, title])).rows[0].o;

describe("the one sentence that visitors may read", () => {
  // blurb() in lib/present.ts and first_sentence() in the database have to agree.
  const TITLE = "$10 bandage helped save a boy, and nurses sang";
  const PIECES = [
    "Volunteers across the county spent the weekend wrapping gifts", "The food bank received a $10,000 grant", "by Dec. 24", "St. Mary's hospital in the U.S. Virgin Islands",
    "10 bandage helped: ", "The report was . The end", "AUSTIN, Texas (AP) — ", "LONDON - ", "“We did it!” she said", "élan Été Ñandú", "Read more", "nurses sang", "J. K. Rowling gave toys", "word ".repeat(70),
  ];
  const ENDS = [". ", "! ", "? ", ".” ", "... ", "… ", " ", ", ", ".) ", ".", "\n\n"];
  it("is the one the site shows", async () => {
    let seed = 7;
    const pick = <T,>(list: T[]) => list[(seed = (seed * 48271) % 2147483647) % list.length];
    let some = 0;
    for (let i = 0; i < 1500; i++) {
      const text = Array.from({ length: 1 + (i % 5) }, () => pick(PIECES) + pick(ENDS)).join("");
      const shown = blurb(text, TITLE);
      if (shown) some++;
      const got = await opening(text, TITLE);
      expect(got, text).toBe(shown);
      expect((got ?? "").length).toBeLessThanOrEqual(320);
    }
    expect(some).toBeGreaterThan(300);
  });
  it("is nothing when there is no text", async () => {
    expect(await opening(null)).toBeNull();
    expect(await opening("")).toBeNull();
  });
});
