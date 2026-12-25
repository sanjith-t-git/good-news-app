import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createStory, createUser, freshDatabase } from "./harness";

let db: PGlite;

const vec = (axis: number, tilt = 0): string => {
  const v = new Array(384).fill(0);
  v[axis] = 1;
  v[(axis + 1) % 384] = tilt;
  const norm = Math.hypot(...v);
  return `[${v.map((x) => x / norm).join(",")}]`;
};

const addArticle = async (
  story: number | null,
  url: string,
  outlet: string,
  v: string | null,
  fetchedDaysAgo = 0,
): Promise<number> => {
  const res = await db.query<{ id: number }>(
    `insert into public.articles (url, outlet, title, story_id, published_at, fetched_at)
     values ($1, $2, 'A headline', $3, now() - make_interval(days => $4),
             now() - make_interval(days => $4))
     returning id`,
    [url, outlet, story, fetchedDaysAgo],
  );
  const id = res.rows[0].id;
  if (v) {
    await db.query(
      `insert into public.article_embeddings (article_id, embedding)
       values ($1, $2::extensions.halfvec)`,
      [id, v],
    );
  }
  return id;
};

const setStory = (id: number, sql: string) =>
  db.query(`update public.stories set ${sql} where id = $1`, [id]);

let active: number;
let quietCandidate: number;
let finished: number;
let first: number;

beforeAll(async () => {
  db = await freshDatabase();
  active = await createStory(db, { title: "Library rebuild", country: "GB" });
  quietCandidate = await createStory(db, {
    title: "Wetland restored",
    country: "KE",
  });
  finished = await createStory(db, {
    title: "Clinic opened",
    country: "KE",
    status: "resolved",
  });
  await setStory(quietCandidate, "last_update_at = now() - interval '61 days'");
  for (const id of [active, quietCandidate, finished]) {
    await db.query(
      `insert into public.story_centroids (story_id, centroid) values ($1, $2::extensions.halfvec)`,
      [id, vec(id)],
    );
  }
  first = await addArticle(active, "https://a.example/1", "a.example", vec(0));
  await addArticle(active, "https://b.example/2", "b.example", vec(0, 1));
  await addArticle(finished, "https://c.example/3", "c.example", vec(5));
  await addArticle(null, "https://d.example/old", "d.example", null, 5);
  await addArticle(null, "https://d.example/new", "d.example", null, 0);
});

afterAll(async () => {
  await db.close();
});

describe("story_article_similarities", () => {
  it("returns each earlier article's similarity, leaving out the new article", async () => {
    const res = await as(db, "service_role", null, () =>
      db.query<{ article_id: number; outlet: string; similarity: number }>(
        `select * from public.story_article_similarities($1, $2::extensions.halfvec, $3)`,
        [active, vec(0), first],
      ),
    );
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].outlet).toBe("b.example");
    expect(res.rows[0].similarity).toBeCloseTo(Math.SQRT1_2, 2);
  });
});

describe("match_active_stories", () => {
  it("matches quiet stories, but not ones whose last article is older than the window", async () => {
    await setStory(active, "status = 'quiet'");
    const match = () =>
      as(db, "service_role", null, () =>
        db.query<{ story_id: number }>(
          `select story_id from public.match_active_stories($1::extensions.halfvec, 5)`,
          [vec(active)],
        ),
      );
    expect((await match()).rows.map((r) => r.story_id)).toContain(active);
    await setStory(active, "last_article_at = now() - interval '91 days'");
    expect((await match()).rows.map((r) => r.story_id)).not.toContain(active);
    await setStory(active, "status = 'developing', last_article_at = now()");
  });
});

describe("mark_quiet_stories", () => {
  it("marks stories with no meaningful update for 60 days as quiet", async () => {
    const res = await as(db, "service_role", null, () =>
      db.query<{ n: number }>(`select public.mark_quiet_stories(60) as n`),
    );
    expect(res.rows[0].n).toBe(1);
    const s = await db.query<{ id: number; status: string }>(
      `select id, status from public.stories order by id`,
    );
    expect(s.rows.find((r) => r.id === quietCandidate)?.status).toBe("quiet");
    expect(s.rows.find((r) => r.id === active)?.status).toBe("developing");
  });
});

describe("cleanup_pipeline_data", () => {
  it("drops old storyless articles and finished stories' embeddings", async () => {
    const res = await as(db, "service_role", null, () =>
      db.query<{ r: Record<string, number> }>(
        `select public.cleanup_pipeline_data() as r`,
      ),
    );
    expect(res.rows[0].r).toMatchObject({
      articles: 1,
      embeddings: 1,
      centroids: 1,
    });
    const urls = await db.query<{ url: string }>(
      `select url from public.articles order by url`,
    );
    expect(urls.rows.map((r) => r.url)).toContain("https://d.example/new");
    expect(urls.rows.map((r) => r.url)).not.toContain("https://d.example/old");
    const emb = await db.query<{ n: number }>(
      `select count(*)::int as n from public.article_embeddings`,
    );
    expect(emb.rows[0].n).toBe(2); // the active story keeps its embeddings
  });
});

describe("permissions", () => {
  it("keeps the tracking functions away from visitors and users", async () => {
    const user = await createUser(db);
    for (const sql of [
      `select public.mark_quiet_stories(60)`,
      `select public.cleanup_pipeline_data()`,
      `select * from public.story_article_similarities(1, '${vec(0)}'::extensions.halfvec)`,
    ]) {
      await expect(as(db, "anon", null, () => db.query(sql))).rejects.toThrow(
        /permission denied/,
      );
      await expect(
        as(db, "authenticated", user, () => db.query(sql)),
      ).rejects.toThrow(/permission denied/);
    }
  });
});

describe("update review queue", () => {
  let story: number;
  let pending: number;
  let stale: number;

  beforeAll(async () => {
    story = await createStory(db, { title: "Shelter rebuild", country: "US" });
    const a = await addArticle(
      story,
      "https://e.example/1",
      "e.example",
      null,
      3,
    );
    const b = await addArticle(
      story,
      "https://f.example/2",
      "f.example",
      null,
      0,
    );
    const ins = async (sql: string) =>
      (await db.query<{ id: number }>(sql)).rows[0].id;
    pending = await ins(
      `insert into public.story_updates (story_id, article_ids, update_text)
       values (${story}, '{${b}}', 'Shelter opens') returning id`,
    );
    stale = await ins(
      `insert into public.story_updates (story_id, article_ids, update_text, created_at)
       values (${story}, '{${a}}', 'Old proposal', now() - interval '2 days') returning id`,
    );
  });

  it("lists pending updates with their articles and the story's earlier headlines", async () => {
    const res = await as(db, "service_role", null, () =>
      db.query<{
        update_id: number;
        update_articles: { outlet: string }[];
        earlier_headlines: { outlet: string }[];
      }>(`select * from public.update_review_queue(10)`),
    );
    const row = res.rows.find((r) => r.update_id === pending);
    expect(row?.update_articles.map((a) => a.outlet)).toEqual(["f.example"]);
    expect(row?.earlier_headlines.map((a) => a.outlet)).toEqual(["e.example"]);
  });

  it("hides pending updates from visitors until approved, then moves the story", async () => {
    const visible = () =>
      as(db, "anon", null, () =>
        db.query(`select id from public.story_updates where id = $1`, [
          pending,
        ]),
      );
    expect((await visible()).rows).toHaveLength(0);
    const ok = await as(db, "service_role", null, () =>
      db.query<{ ok: boolean }>(
        `select public.review_update($1, true, 'Opened, was planned') as ok`,
        [pending],
      ),
    );
    expect(ok.rows[0].ok).toBe(true);
    expect((await visible()).rows).toHaveLength(1);
    const s = await db.query<{ status: string }>(
      `select status from public.stories where id = $1`,
      [story],
    );
    expect(s.rows[0].status).toBe("developing");
    const again = await as(db, "service_role", null, () =>
      db.query<{ ok: boolean }>(
        `select public.review_update($1, false, 'x') as ok`,
        [pending],
      ),
    );
    expect(again.rows[0].ok).toBe(false); // decisions are never overwritten
  });

  it("expires proposals nobody reviewed within a day", async () => {
    const res = await as(db, "service_role", null, () =>
      db.query<{ n: number }>(`select public.expire_pending_updates(24) as n`),
    );
    expect(res.rows[0].n).toBe(1);
    const u = await db.query<{ review_status: string }>(
      `select review_status from public.story_updates where id = $1`,
      [stale],
    );
    expect(u.rows[0].review_status).toBe("expired");
  });

  it("keeps the queue away from visitors and users", async () => {
    const user = await createUser(db);
    for (const sql of [
      `select * from public.update_review_queue(10)`,
      `select public.review_update(1, true, 'x')`,
      `select public.expire_pending_updates(24)`,
    ]) {
      await expect(as(db, "anon", null, () => db.query(sql))).rejects.toThrow(
        /permission denied/,
      );
      await expect(
        as(db, "authenticated", user, () => db.query(sql)),
      ).rejects.toThrow(/permission denied/);
    }
  });
});

describe("reviewer token", () => {
  const TOKEN = "t".repeat(20) + "-reviewer-token-for-tests-0123456789";
  let story: number;
  let update: number;

  beforeAll(async () => {
    await db.query(
      `insert into public.reviewer_tokens (token_hash, label)
       values (encode(sha256(convert_to($1, 'UTF8')), 'hex'), 'test')`,
      [TOKEN],
    );
    story = await createStory(db, { title: "Library rebuild", country: "US" });
    const a = await addArticle(
      story,
      "https://g.example/1",
      "g.example",
      null,
      0,
    );
    update = (
      await db.query<{ id: number }>(
        `insert into public.story_updates (story_id, article_ids, update_text)
         values ($1, array[$2::bigint], 'Library reopens') returning id`,
        [story, a],
      )
    ).rows[0].id;
  });

  it("lists and decides pending updates with a valid token", async () => {
    const list = await as(db, "anon", null, () =>
      db.query<{ q: { update_id: number } }>(
        `select q from public.reviewer_queue($1, 50) q`,
        [TOKEN],
      ),
    );
    expect(list.rows.map((r) => r.q.update_id)).toContain(update);
    const ok = await as(db, "anon", null, () =>
      db.query<{ ok: boolean }>(
        `select public.reviewer_decide($1, $2, true, 'Reopened after rebuild') as ok`,
        [TOKEN, update],
      ),
    );
    expect(ok.rows[0].ok).toBe(true);
  });

  it("refuses a wrong, missing or revoked token and an empty note", async () => {
    for (const token of ["x".repeat(40), "", null]) {
      await expect(
        as(db, "anon", null, () =>
          db.query(`select * from public.reviewer_queue($1, 5)`, [token]),
        ),
      ).rejects.toThrow(/invalid reviewer token/);
    }
    await expect(
      as(db, "anon", null, () =>
        db.query(`select public.reviewer_decide($1, 1, true, '  ')`, [TOKEN]),
      ),
    ).rejects.toThrow(/note is required/);
    await db.query(`update public.reviewer_tokens set revoked_at = now()`);
    await expect(
      as(db, "anon", null, () =>
        db.query(`select * from public.reviewer_queue($1, 5)`, [TOKEN]),
      ),
    ).rejects.toThrow(/invalid reviewer token/);
  });

  it("keeps the token table and the underlying functions closed to visitors", async () => {
    for (const sql of [
      `select * from public.reviewer_tokens`,
      `select public.check_reviewer_token('x')`,
      `select * from public.update_review_queue(5)`,
    ]) {
      await expect(as(db, "anon", null, () => db.query(sql))).rejects.toThrow(
        /permission denied/,
      );
    }
    const user = await createUser(db);
    await expect(
      as(db, "authenticated", user, () =>
        db.query(`select * from public.reviewer_queue('x', 5)`),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("grouping by the reviewer", () => {
  const TOKEN = "g".repeat(20) + "-grouping-reviewer-token-0123456789";
  let target: number;
  let other: number;
  let single: number;
  let singleArticle: number;

  const makeSingle = async (
    axis: number,
    url: string,
  ): Promise<[number, number]> => {
    const s = await createStory(db, { title: "One article", status: "new" });
    const a = await addArticle(s, url, "s.example", vec(axis, 0.1), 0);
    return [s, a];
  };

  beforeAll(async () => {
    await db.query(
      `insert into public.reviewer_tokens (token_hash, label)
       values (encode(sha256(convert_to($1, 'UTF8')), 'hex'), 'grouping test')`,
      [TOKEN],
    );
    target = await createStory(db, {
      title: "Clinic plan",
      status: "developing",
    });
    await setStory(target, `first_seen_at = now() - interval '5 days'`);
    await addArticle(target, "https://t.example/1", "t.example", vec(200), 3);
    other = await createStory(db, { title: "Unrelated", status: "developing" });
    await setStory(other, `first_seen_at = now() - interval '5 days'`);
    await addArticle(other, "https://o.example/1", "o.example", vec(250), 3);
    [single, singleArticle] = await makeSingle(200, "https://s.example/1");
  });

  it("lists recent one-article stories with the nearest earlier story first", async () => {
    const res = await as(db, "anon", null, () =>
      db.query<{ q: { story_id: number; candidates: { story_id: number }[] } }>(
        `select q from public.reviewer_grouping_queue($1, 36, 50) q`,
        [TOKEN],
      ),
    );
    const row = res.rows.find((r) => r.q.story_id === single);
    expect(row?.q.candidates[0].story_id).toBe(target);
  });

  it("moves the article, removes the emptied story, logs it and proposes an update", async () => {
    const res = await as(db, "anon", null, () =>
      db.query<{ r: { moved: boolean; proposed_update: number | null } }>(
        `select public.reviewer_move_article($1, $2, $3, 'Same clinic, now open') as r`,
        [TOKEN, singleArticle, target],
      ),
    );
    expect(res.rows[0].r.moved).toBe(true);
    expect(res.rows[0].r.proposed_update).not.toBeNull();
    const t = await db.query<{ article_count: number }>(
      `select article_count from public.stories where id = $1`,
      [target],
    );
    expect(t.rows[0].article_count).toBe(2);
    const gone = await db.query(`select 1 from public.stories where id = $1`, [
      single,
    ]);
    expect(gone.rows).toHaveLength(0);
    const log = await db.query(
      `select 1 from public.grouping_moves where article_id = $1 and to_story = $2`,
      [singleArticle, target],
    );
    expect(log.rows).toHaveLength(1);
    const u = await db.query<{ review_status: string }>(
      `select review_status from public.story_updates where id = $1`,
      [res.rows[0].r.proposed_update],
    );
    expect(u.rows[0].review_status).toBe("pending");
  });

  it("keeps a story off the queue once checked", async () => {
    const [s] = await makeSingle(250, "https://s.example/2");
    const kept = await as(db, "anon", null, () =>
      db.query<{ ok: boolean }>(
        `select public.reviewer_keep_story($1, $2) as ok`,
        [TOKEN, s],
      ),
    );
    expect(kept.rows[0].ok).toBe(true);
    const res = await as(db, "anon", null, () =>
      db.query<{ q: { story_id: number } }>(
        `select q from public.reviewer_grouping_queue($1, 36, 50) q`,
        [TOKEN],
      ),
    );
    expect(res.rows.map((r) => r.q.story_id)).not.toContain(s);
  });

  it("refuses to move from a followed or kept story, or into a newer one", async () => {
    const [s, a] = await makeSingle(200, "https://s.example/3");
    const user = await createUser(db);
    await db.query(
      `insert into public.follows (user_id, story_id) values ($1, $2)`,
      [user, s],
    );
    const r1 = await db.query<{ r: { moved: boolean } }>(
      `select public.move_article($1, $2, 'x') as r`,
      [a, target],
    );
    expect(r1.rows[0].r.moved).toBe(false);
    const [s3, a3] = await makeSingle(200, "https://s.example/5");
    await db.query(`insert into public.kept_stories (user_id, story_id, kept_on) values ($1, $2, current_date)`, [user, s3]);
    const r3 = await db.query<{ r: { moved: boolean } }>(`select public.move_article($1, $2, 'x') as r`, [a3, target]);
    expect(r3.rows[0].r.moved, "kept in a treehouse").toBe(false);
    const [s2, a2] = await makeSingle(200, "https://s.example/4");
    const newer = await createStory(db, { title: "Newer", status: "new" });
    await setStory(newer, `first_seen_at = now() + interval '1 minute'`);
    const r2 = await db.query<{ r: { moved: boolean } }>(
      `select public.move_article($1, $2, 'x') as r`,
      [a2, newer],
    );
    expect(r2.rows[0].r.moved).toBe(false);
    const still = await db.query(`select 1 from public.stories where id = $1`, [
      s2,
    ]);
    expect(still.rows).toHaveLength(1);
  });

  it("keeps the grouping functions and the move log closed without a token", async () => {
    for (const sql of [
      `select * from public.grouping_queue(36, 5)`,
      `select public.move_article(1, 1, 'x')`,
      `select public.keep_story(1)`,
      `select * from public.grouping_moves`,
    ]) {
      await expect(as(db, "anon", null, () => db.query(sql))).rejects.toThrow(
        /permission denied/,
      );
    }
    await expect(
      as(db, "anon", null, () =>
        db.query(`select * from public.reviewer_grouping_queue($1, 36, 5)`, [
          "x".repeat(40),
        ]),
      ),
    ).rejects.toThrow(/invalid reviewer token/);
  });
});
