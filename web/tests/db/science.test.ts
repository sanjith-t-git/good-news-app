import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, freshDatabase } from "./harness";

const TOKEN = "s".repeat(20) + "-science-reviewer-token-0123456789";
let db: PGlite;

async function addPick(n: number, score: number, health: boolean, hoursAgo = 1) {
  const res = await db.query<{ id: number }>(
    `insert into public.science_candidates
       (url, title_key, title, outlet, published_at, science_score, is_health, record, created_at)
     values ($1, $2, $2, 'a.org', now(), $3, $4, '{}', now() - make_interval(hours => $5))
     returning id`,
    [`https://a.org/${n}`, `pick ${n}`, score, health, hoursAgo],
  );
  return res.rows[0].id;
}

const asReviewer = <T>(sql: string, args: unknown[]) =>
  as(db, "anon", null, () => db.query<T>(sql, args));

describe("science and health picks", () => {
  let space: number, health: number, old: number;

  beforeAll(async () => {
    db = await freshDatabase();
    await db.query(
      `insert into public.reviewer_tokens (token_hash, label)
       values (encode(sha256(convert_to($1, 'UTF8')), 'hex'), 'science test')`,
      [TOKEN],
    );
    space = await addPick(1, 0.9, false);
    health = await addPick(2, 0.6, true);
    old = await addPick(3, 0.95, true, 40);
  });

  it("lists recent pending picks, health first", async () => {
    const res = await asReviewer<{ q: { candidate_id: number } }>(
      `select q from public.reviewer_science_queue($1, 10) q`,
      [TOKEN],
    );
    expect(res.rows.map((r) => r.q.candidate_id)).toEqual([health, space]);
  });

  it("records one decision per pick", async () => {
    const decide = (id: number, kind: string | null) =>
      asReviewer<{ ok: boolean }>(
        `select public.reviewer_decide_science($1, $2, $3, 'A reason') as ok`,
        [TOKEN, id, kind],
      );
    expect((await decide(health, "health_medicine")).rows[0].ok).toBe(true);
    expect((await decide(space, null)).rows[0].ok).toBe(true);
    expect((await decide(space, "science_space")).rows[0].ok).toBe(false);
    const rows = await db.query<{ status: string; category: string | null }>(
      `select status, category from public.science_candidates where id in ($1, $2) order by id`,
      [space, health],
    );
    expect(rows.rows).toEqual([
      { status: "rejected", category: null },
      { status: "approved", category: "health_medicine" },
    ]);
  });

  it("refuses other categories and empty notes", async () => {
    const id = await addPick(4, 0.5, false);
    await expect(
      asReviewer(`select public.reviewer_decide_science($1, $2, 'community', 'x')`, [TOKEN, id]),
    ).rejects.toThrow(/category must be/);
    await expect(
      asReviewer(`select public.reviewer_decide_science($1, $2, null, ' ')`, [TOKEN, id]),
    ).rejects.toThrow(/note is required/);
  });

  it("expires old picks", async () => {
    const res = await db.query<{ n: number }>(`select public.expire_science_candidates(36) as n`);
    expect(res.rows[0].n).toBe(1);
    const row = await db.query<{ status: string }>(
      `select status from public.science_candidates where id = $1`,
      [old],
    );
    expect(row.rows[0].status).toBe("expired");
  });

  it("stays closed to visitors", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      for (const sql of [
        `select * from public.science_candidates`,
        `select * from public.science_queue(5)`,
        `select public.decide_science(1, null, 'x')`,
        `select public.expire_science_candidates(1)`,
      ]) {
        await expect(as(db, role, null, () => db.query(sql))).rejects.toThrow(/permission denied/);
      }
    }
    await expect(
      asReviewer(`select * from public.reviewer_science_queue($1, 5)`, ["x".repeat(40)]),
    ).rejects.toThrow(/invalid reviewer token/);
  });
});
