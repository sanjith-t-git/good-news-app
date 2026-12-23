import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, freshDatabase } from "./harness";

const TOKEN = "c".repeat(20) + "-context-reviewer-token-0123456789";
const TEXT =
  "Neighbors spent the dry season putting the dunes back by hand, and 12 nests have hatched so far.\n\n" +
  "The group raised £2,360 for the work and hopes to fence off the rest of the beach next year.";
let db: PGlite;
let n = 0;

async function addStory(
  o: { score?: number | null; seen?: string; category?: string; good?: boolean; status?: string } = {},
) {
  n += 1;
  const story = await db.query<{ id: number }>(
    `insert into public.stories (title, category, status, first_seen_at)
     values ($1, $2, $3, $4::timestamptz) returning id`,
    [`Story ${n}`, o.category ?? null, o.status ?? "new", o.seen ?? new Date().toISOString()],
  );
  const id = story.rows[0].id;
  await db.query(
    `insert into public.articles (url, title, outlet, story_id, is_good_news, feel_good_score, published_at)
     values ($1, $2, 'a.org', $3, $4, $5, now())`,
    [`https://a.org/c${n}`, `Story ${n}`, id, o.good ?? true, o.score === undefined ? 0.9 : o.score],
  );
  return id;
}

const asReviewer = <T>(sql: string, args: unknown[]) => as(db, "anon", null, () => db.query<T>(sql, args));
const queue = async () =>
  (
    await asReviewer<{ q: { story_id: number } }>(`select q from public.reviewer_context_queue($1, 50) q`, [TOKEN])
  ).rows.map((r) => r.q.story_id);
const write = async (id: number, text: string | null) =>
  (await asReviewer<{ ok: boolean }>(`select public.reviewer_set_context($1, $2, $3) as ok`, [TOKEN, id, text]))
    .rows[0].ok;
const place = async (id: number, country: string | null, region: string | null, token = TOKEN) =>
  (
    await asReviewer<{ ok: boolean }>(`select public.reviewer_set_country($1, $2, $3, $4) as ok`, [
      token,
      id,
      country,
      region,
    ])
  ).rows[0].ok;
const saved = async (id: number) =>
  (await db.query<{ context: string | null }>(`select context from public.stories where id = $1`, [id])).rows[0]
    .context;

describe("the story so far", () => {
  let warm: number, warmer: number, science: number;

  beforeAll(async () => {
    db = await freshDatabase();
    await db.query(
      `insert into public.reviewer_tokens (token_hash, label)
       values (encode(sha256(convert_to($1, 'UTF8')), 'hex'), 'context test')`,
      [TOKEN],
    );
    warm = await addStory({ score: 0.87 });
    warmer = await addStory({ score: 0.97 });
    science = await addStory({ score: 0.2, category: "science_space" });
    await addStory({ good: false });
    await addStory({ status: "closed" });
    await addStory({ seen: new Date(Date.now() - 50 * 3600e3).toISOString() });
  });

  it("lists the stories the site shows, warmest first", async () => {
    expect(await queue()).toEqual([warmer, science, warm]);
  });

  it("applies the score to stories from before the feel-good rule", async () => {
    const rows = await db.query<{ a: boolean; b: boolean }>(
      `with old as (
         insert into public.stories (title, first_seen_at) values ('Old', '2026-12-18T20:00:00Z') returning *),
       art as (
         insert into public.articles (url, title, outlet, story_id, is_good_news, feel_good_score)
         select 'https://a.org/old', 'Old', 'a.org', id, true, 0.5 from old returning 1)
       select true as a, true as b from art`,
    );
    expect(rows.rows).toHaveLength(1);
    const { id } = (await db.query<{ id: number }>(`select id from public.stories where title = 'Old'`)).rows[0];
    await db.query(
      `insert into public.story_updates (story_id, update_text, review_status, reviewed_at)
       values ($1, 'News', 'approved', now())`,
      [id],
    );
    expect(await queue()).not.toContain(id);
    await db.query(`update public.articles set feel_good_score = 0.86 where story_id = $1`, [id]);
    expect(await queue()).toContain(id);
    await db.query(`delete from public.stories where id = $1`, [id]);
  });

  it("lets the country be set while a story waits, and only then", async () => {
    const at = async (id: number) =>
      (await db.query(`select country, region from public.stories where id = $1`, [id])).rows[0];
    expect(await place(warmer, "DE", "europe")).toBe(true);
    const shown = await asReviewer<{ q: { country: string } }>(
      `select q from public.reviewer_context_queue($1, 1) q`,
      [TOKEN],
    );
    expect(shown.rows[0].q.country).toBe("DE");
    expect(await place(warmer, null, null)).toBe(true);
    expect(await at(warmer)).toEqual({ country: null, region: null });
    expect(await place(warmer, "US", "north_america")).toBe(true);

    await expect(place(warmer, "US", null)).rejects.toThrow(/needs its region/);
    await expect(place(warmer, "Germany", "europe")).rejects.toThrow(/country_code/);
    await expect(place(warmer, "DE", "europe", "x".repeat(40))).rejects.toThrow(/invalid reviewer token/);
    expect(await at(warmer)).toEqual({ country: "US", region: "north_america" });

    await db.exec("begin");
    await write(warmer, TEXT);
    expect(await place(warmer, "DE", "europe")).toBe(false);
    expect(await at(warmer)).toEqual({ country: "US", region: "north_america" });
    await db.exec("rollback");
  });

  it("saves a text once", async () => {
    expect(await write(warmer, TEXT)).toBe(true);
    expect(await saved(warmer)).toBe(TEXT);
    expect(await write(warmer, TEXT.replace("12", "13"))).toBe(false);
    expect(await saved(warmer)).toBe(TEXT);
    expect(await queue()).toEqual([science, warm]);
  });

  it("lets a story be passed over", async () => {
    expect(await write(science, null)).toBe(true);
    expect(await saved(science)).toBeNull();
    expect(await queue()).toEqual([warm]);
  });

  it("refuses links, markup and wrong sizes", async () => {
    for (const bad of [
      `${TEXT} See https://spam.example`,
      `${TEXT} See www.spam.example`,
      `${TEXT} Write to a@b.org`,
      `${TEXT} <b>Wow</b>`,
      `${TEXT} [here](x)`,
      `${TEXT}\tTab`,
      "Too short.",
      "Word ".repeat(400),
      [TEXT, TEXT].join("\n\n"),
    ])
      await expect(write(warm, bad)).rejects.toThrow(/the text must be/);
    expect(await saved(warm)).toBeNull();
  });

  it("takes one short paragraph when the news is short", async () => {
    await expect(write(warm, "Word ".repeat(15).trim())).rejects.toThrow(/80 to 1600/);
    await db.exec("begin");
    const short = "Firefighters in Reading have given $10,000 worth of gifts and supplies to families.";
    expect(await write(warm, short)).toBe(true);
    expect(await saved(warm)).toBe(short);
    await db.exec("rollback");
  });

  it("asks again after an approved update, and keeps the old text if passed", async () => {
    const add = (status: string) =>
      db.query(
        `insert into public.story_updates (story_id, update_text, review_status, reviewed_at)
         values ($1, 'More nests hatched', $2, clock_timestamp())`,
        [warmer, status],
      );
    await add("rejected");
    expect(await queue()).toEqual([warm]);
    await add("approved");
    expect(await queue()).toEqual([warmer, warm]);
    expect(await write(warmer, null)).toBe(true);
    expect(await saved(warmer)).toBe(TEXT);
    expect(await queue()).toEqual([warm]);
  });

  it("stays closed to visitors, who can still read the text", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      for (const sql of [`select * from public.context_queue(5)`, `select public.set_context(1, null)`, `select public.set_country(1, null, null)`])
        await expect(as(db, role, null, () => db.query(sql))).rejects.toThrow(/permission denied/);
      const res = await as(db, role, null, () =>
        db.query<{ context: string }>(`select context from public.stories where id = $1`, [warmer]),
      );
      expect(res.rows[0].context).toBe(TEXT);
    }
    await expect(
      asReviewer(`select public.reviewer_set_context($1, $2, $3)`, ["x".repeat(40), warm, TEXT]),
    ).rejects.toThrow(/invalid reviewer token/);
  });
});
