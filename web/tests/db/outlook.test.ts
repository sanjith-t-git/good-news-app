import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createStory, freshDatabase } from "./harness";

let db: PGlite;
const TOKEN = "o".repeat(20) + "-outlook-reviewer-token-0123456789";

const addArticle = async (story: number, title: string): Promise<number> => {
  const res = await db.query<{ id: number }>(
    `insert into public.articles (url, outlet, title, story_id, is_good_news, published_at)
     values ($1, 'x.example', $2, $3, true, now()) returning id`,
    [`https://x.example/${Math.random()}`, title, story],
  );
  return res.rows[0].id;
};

const newStory = async (title: string): Promise<number> => {
  const id = await createStory(db, { title, status: "new" });
  await addArticle(id, title);
  return id;
};

const addUpdate = async (story: number, text: string): Promise<number> => {
  const res = await db.query<{ id: number }>(
    `insert into public.story_updates (story_id, update_text) values ($1, $2) returning id`,
    [story, text],
  );
  return res.rows[0].id;
};

type Row = { q: { story_id: number; updates: unknown[]; articles: unknown[] } };
const queue = async () =>
  (
    await as(db, "anon", null, () =>
      db.query<Row>(`select q from public.reviewer_outlook_queue($1, 50) q`, [
        TOKEN,
      ]),
    )
  ).rows.map((r) => r.q);

const decide = (story: number, outlook: string, note: string | null = null) =>
  as(db, "anon", null, () =>
    db.query<{ ok: boolean }>(
      `select public.reviewer_set_outlook($1, $2, $3, $4) as ok`,
      [TOKEN, story, outlook, note],
    ),
  ).then((r) => r.rows[0].ok);

const story = (id: number) =>
  db
    .query<{
      complete: boolean | null;
      watch_for: string | null;
      status: string;
      resolved_at: string | null;
    }>(
      `select complete, watch_for, status, resolved_at from public.stories where id = $1`,
      [id],
    )
    .then((r) => r.rows[0]);

// The test database's clock counts in milliseconds, so a decision and an approval made one
// after the other can carry the same time.
const approve = async (update: number) => {
  await new Promise((r) => setTimeout(r, 5));
  await db.query(`select public.review_update($1, true, 'New step')`, [update]);
};

beforeAll(async () => {
  db = await freshDatabase();
  await db.query(
    `insert into public.reviewer_tokens (token_hash, label)
     values (encode(sha256(convert_to($1, 'UTF8')), 'hex'), 'outlook test')`,
    [TOKEN],
  );
});

describe("how each story stands", () => {
  it("lists new stories nobody has judged, with their articles", async () => {
    const id = await newStory("Firefighters rescue guinea pigs");
    const row = (await queue()).find((q) => q.story_id === id);
    expect(row?.articles).toHaveLength(1);
    expect(row?.updates).toEqual([]);
  });

  it("marks a one-off report complete, and it leaves the queue", async () => {
    const id = await newStory("Toy giveaway helps 86 children");
    expect(await decide(id, "complete")).toBe(true);
    expect(await story(id)).toMatchObject({
      complete: true,
      watch_for: null,
      status: "new",
    });
    expect((await queue()).map((q) => q.story_id)).not.toContain(id);
    expect(await decide(id, "open", "Whether anything else happens")).toBe(
      false,
    );
  });

  it("keeps a line on what to watch for in an open story", async () => {
    const id = await newStory("Kettle drive makes final push to reach $250k");
    expect(
      await decide(
        id,
        "open",
        "Whether the kettles reach $250,000 by Christmas Eve",
      ),
    ).toBe(true);
    expect(await story(id)).toMatchObject({
      complete: false,
      watch_for: "Whether the kettles reach $250,000 by Christmas Eve",
    });
  });

  it("refuses an open story without a plain watch line, and unknown outlooks", async () => {
    const id = await newStory("Family seeks a liver donor");
    await expect(decide(id, "open")).rejects.toThrow(/watch for/);
    await expect(
      decide(id, "open", "See https://x.example for more"),
    ).rejects.toThrow(/plain/);
    await expect(decide(id, "done")).rejects.toThrow(
      /complete, open or resolved/,
    );
    expect(await story(id)).toMatchObject({ complete: null });
  });

  it("reopens a completed story when an update is approved, and asks again", async () => {
    const id = await newStory("Shelter opens its doors");
    await decide(id, "complete");
    await approve(await addUpdate(id, "The shelter is adding 40 more beds"));
    expect(await story(id)).toMatchObject({
      complete: null,
      status: "developing",
    });
    const row = (await queue()).find((q) => q.story_id === id);
    expect(row?.updates).toHaveLength(1);
    await expect(decide(id, "complete")).rejects.toThrow(/resolved/);
    expect(await decide(id, "open", "When the 40 new beds are ready")).toBe(
      true,
    );
  });

  it("resolves an open story whose update brought the ending", async () => {
    const id = await newStory("Town raises money for a new playground");
    await expect(decide(id, "resolved")).rejects.toThrow(/complete/);
    await decide(id, "open", "Whether the playground gets built");
    await approve(await addUpdate(id, "The playground opened on Saturday"));
    expect((await queue()).map((q) => q.story_id)).toContain(id);
    expect(await decide(id, "resolved")).toBe(true);
    const s = await story(id);
    expect(s.status).toBe("resolved");
    expect(s.resolved_at).not.toBeNull();
    expect(s.watch_for).toBe("Whether the playground gets built");
  });

  it("never marks a completed story quiet", async () => {
    const done = await newStory("Prize awarded to a young scientist");
    const open = await newStory("Appeal for a new ambulance");
    await decide(done, "complete");
    await db.query(
      `update public.stories set last_update_at = now() - interval '90 days' where id in ($1, $2)`,
      [done, open],
    );
    await db.query(`select public.mark_quiet_stories(60)`);
    expect((await story(done)).status).toBe("new");
    expect((await story(open)).status).toBe("quiet");
  });

  it("is only open to the reviewer token", async () => {
    const id = await newStory("Library gets a grant");
    await expect(
      as(db, "anon", null, () =>
        db.query(
          `select public.reviewer_set_outlook('wrong-token', $1, 'complete')`,
          [id],
        ),
      ),
    ).rejects.toThrow();
    await expect(
      as(db, "anon", null, () =>
        db.query(`select public.set_outlook($1, 'complete')`, [id]),
      ),
    ).rejects.toThrow(/permission/);
    await expect(
      as(db, "authenticated", null, () =>
        db.query(`select public.reviewer_outlook_queue($1)`, [TOKEN]),
      ),
    ).rejects.toThrow(/permission/);
  });
});
