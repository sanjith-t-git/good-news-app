import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createStory, freshDatabase } from "./harness";

let db: PGlite;
const TOKEN = "j".repeat(20) + "-join-reviewer-token-0123456789";

const vec = (axis: number): string => {
  const v = new Array(384).fill(0);
  v[axis] = 1;
  return `[${v.join(",")}]`;
};

const addArticle = async (
  story: number,
  title: string,
  axis: number,
): Promise<number> => {
  const res = await db.query<{ id: number }>(
    `insert into public.articles (url, outlet, title, story_id, story_country, published_at)
     values ($1, 'x.example', $2, $3, 'US', now()) returning id`,
    [`https://x.example/${Math.random()}`, title, story],
  );
  const id = res.rows[0].id;
  await db.query(
    `insert into public.article_embeddings (article_id, embedding)
     values ($1, $2::extensions.halfvec)`,
    [id, vec(axis)],
  );
  return id;
};

type Row = {
  q: {
    article: { id: number };
    story: { story_id: number; headlines: unknown[] };
  };
};
const queue = () =>
  as(db, "anon", null, () =>
    db.query<Row>(`select q from public.reviewer_join_queue($1, 36, 50) q`, [
      TOKEN,
    ]),
  );

let story: number;
let first: number;
let right: number;
let wrong: number;

beforeAll(async () => {
  db = await freshDatabase();
  await db.query(
    `insert into public.reviewer_tokens (token_hash, label)
     values (encode(sha256(convert_to($1, 'UTF8')), 'hex'), 'join test')`,
    [TOKEN],
  );
  story = await createStory(db, {
    title: "Augusta Angel Tree",
    country: "US",
    status: "new",
  });
  first = await addArticle(story, "Augusta Angel Tree", 10);
  right = await addArticle(story, "Augusta Angel Tree gifts handed out", 10);
  wrong = await addArticle(story, "Ocala Angel Tree brings gifts", 11);
  await db.query(
    `update public.stories set context = 'About Ocala.', context_checked_at = now()
     where id = $1`,
    [story],
  );
});

describe("joins checked by the reviewer", () => {
  it("lists joined articles with the story's headlines, but not the first article", async () => {
    const ids = (await queue()).rows.map((r) => r.q.article.id);
    expect(ids).toContain(right);
    expect(ids).toContain(wrong);
    expect(ids).not.toContain(first);
    const row = (await queue()).rows.find((r) => r.q.article.id === wrong);
    expect(row?.q.story.headlines).toHaveLength(2);
  });

  it("takes a confirmed join off the queue", async () => {
    const ok = await as(db, "anon", null, () =>
      db.query<{ ok: boolean }>(
        `select public.reviewer_confirm_join($1, $2) as ok`,
        [TOKEN, right],
      ),
    );
    expect(ok.rows[0].ok).toBe(true);
    expect((await queue()).rows.map((r) => r.q.article.id)).not.toContain(
      right,
    );
  });

  it("splits a wrong join into a new story, logs it and clears the old text", async () => {
    const pending = await db.query<{ id: number }>(
      `insert into public.story_updates (story_id, article_ids, update_text)
       values ($1, array[$2::bigint], 'Ocala gifts') returning id`,
      [story, wrong],
    );
    const res = await as(db, "anon", null, () =>
      db.query<{ r: { split: boolean; new_story: number } }>(
        `select public.reviewer_split_article($1, $2, 'Ocala, not Augusta') as r`,
        [TOKEN, wrong],
      ),
    );
    expect(res.rows[0].r.split).toBe(true);
    const created = res.rows[0].r.new_story;
    const moved = await db.query<{ story_id: number }>(
      `select story_id from public.articles where id = $1`,
      [wrong],
    );
    expect(moved.rows[0].story_id).toBe(created);
    const stories = await db.query<{
      id: number;
      title: string;
      article_count: number;
      context: string | null;
    }>(
      `select id, title, article_count, context from public.stories where id in ($1, $2)`,
      [story, created],
    );
    const old = stories.rows.find((s) => s.id === story);
    const fresh = stories.rows.find((s) => s.id === created);
    expect(old?.article_count).toBe(2);
    expect(old?.context).toBeNull();
    expect(fresh?.title).toBe("Ocala Angel Tree brings gifts");
    expect(fresh?.article_count).toBe(1);
    const centroid = await db.query(
      `select 1 from public.story_centroids where story_id = $1`,
      [created],
    );
    expect(centroid.rows).toHaveLength(1);
    const update = await db.query<{ review_status: string }>(
      `select review_status from public.story_updates where id = $1`,
      [pending.rows[0].id],
    );
    expect(update.rows[0].review_status).toBe("rejected");
    const log = await db.query(
      `select 1 from public.grouping_moves where article_id = $1 and from_story = $2 and to_story = $3`,
      [wrong, story, created],
    );
    expect(log.rows).toHaveLength(1);
  });

  it("refuses to split the first article or a finished story's article", async () => {
    const r1 = await db.query<{ r: { split: boolean } }>(
      `select public.split_article($1, 'x') as r`,
      [first],
    );
    expect(r1.rows[0].r.split).toBe(false);
    const done = await createStory(db, { title: "Done", status: "resolved" });
    await addArticle(done, "Done", 20);
    const late = await addArticle(done, "Done again", 20);
    const r2 = await db.query<{ r: { split: boolean } }>(
      `select public.split_article($1, 'x') as r`,
      [late],
    );
    expect(r2.rows[0].r.split).toBe(false);
    await expect(
      db.query(`select public.split_article($1, ' ')`, [right]),
    ).rejects.toThrow(/a note is required/);
  });

  it("keeps the join functions closed without a token", async () => {
    for (const sql of [
      `select * from public.join_queue(36, 5)`,
      `select public.confirm_join(1)`,
      `select public.split_article(1, 'x')`,
    ]) {
      await expect(as(db, "anon", null, () => db.query(sql))).rejects.toThrow(
        /permission denied/,
      );
    }
    await expect(
      as(db, "anon", null, () =>
        db.query(`select public.reviewer_split_article($1, 1, 'x')`, [
          "x".repeat(40),
        ]),
      ),
    ).rejects.toThrow(/invalid reviewer token/);
  });
});
