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
