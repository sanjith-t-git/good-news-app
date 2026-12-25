import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createStory, createUser, freshDatabase } from "./harness";
import {
  EVENT_TYPES,
  SOUVENIR_TYPES,
  STORY_CATEGORIES,
  STORY_STATUSES,
  WORLD_REGIONS,
} from "@/lib/taxonomy";

let db: PGlite;

beforeAll(async () => {
  db = await freshDatabase();
});

afterAll(async () => {
  await db.close();
});

async function enumValues(name: string): Promise<string[]> {
  const res = await db.query<{ v: string }>(
    `select unnest(enum_range(null::public.${name}))::text as v`,
  );
  return res.rows.map((r) => r.v);
}

describe("schema", () => {
  it("turns on row level security for every table in public", async () => {
    const res = await db.query<{ relname: string }>(
      `select c.relname from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(res.rows).toEqual([]);
  });

  it("lets API roles call only the functions meant for them", async () => {
    const res = await db.query<{ role: string; fn: string }>(
      `select r.rolname as role, p.proname as fn
       from pg_proc p cross join pg_roles r
       where p.pronamespace = 'public'::regnamespace
         and r.rolname in ('anon', 'authenticated')
         and has_function_privilege(r.oid, p.oid, 'execute')
       order by 1, 2`,
    );
    expect(res.rows).toEqual([
      // Counters without an id for anyone (site numbers migration).
      { role: "anon", fn: "count_follows" },
      { role: "anon", fn: "count_use" },
      { role: "anon", fn: "count_visit" },
      // Checks a backup token first (account backups migration).
      { role: "anon", fn: "export_accounts" },
      { role: "anon", fn: "other_followers" },
      { role: "anon", fn: "pipeline_health" },
      { role: "anon", fn: "prediction_brier" },
      // A browser saves its own device, by the secret only it has (notifications migration).
      { role: "anon", fn: "push_key" },
      { role: "anon", fn: "remove_push_device" },
      { role: "anon", fn: "reviewer_confirm_join" },
      { role: "anon", fn: "reviewer_context_queue" },
      // Both check a reviewer token before doing anything (reviewer token migration).
      { role: "anon", fn: "reviewer_decide" },
      { role: "anon", fn: "reviewer_decide_science" },
      { role: "anon", fn: "reviewer_grouping_queue" },
      { role: "anon", fn: "reviewer_join_queue" },
      { role: "anon", fn: "reviewer_keep_story" },
      { role: "anon", fn: "reviewer_move_article" },
      { role: "anon", fn: "reviewer_outlook_queue" },
      { role: "anon", fn: "reviewer_queue" },
      { role: "anon", fn: "reviewer_science_queue" },
      { role: "anon", fn: "reviewer_set_context" },
      { role: "anon", fn: "reviewer_set_country" },
      { role: "anon", fn: "reviewer_set_outlook" },
      { role: "anon", fn: "reviewer_split_article" },
      { role: "anon", fn: "save_push_device" },
      { role: "authenticated", fn: "count_follows" },
      { role: "authenticated", fn: "count_use" },
      { role: "authenticated", fn: "count_visit" },
      { role: "authenticated", fn: "delete_my_account" },
      { role: "authenticated", fn: "is_admin" },
      { role: "authenticated", fn: "merge_acorns" },
      { role: "authenticated", fn: "merge_follows" },
      { role: "authenticated", fn: "merge_keeps" },
      { role: "authenticated", fn: "merge_moments" },
      { role: "authenticated", fn: "merge_seen" },
      { role: "authenticated", fn: "merge_stamps" },
      { role: "authenticated", fn: "other_followers" },
      { role: "authenticated", fn: "prediction_brier" },
      { role: "authenticated", fn: "push_key" },
      { role: "authenticated", fn: "remove_push_device" },
      { role: "authenticated", fn: "save_push_device" },
      // Looks for an admin before answering.
      { role: "authenticated", fn: "site_numbers" },
    ]);
  });

  it("keeps database enums in step with the app's lists", async () => {
    expect(await enumValues("story_category")).toEqual(STORY_CATEGORIES.map((c) => c.slug));
    expect(await enumValues("world_region")).toEqual(WORLD_REGIONS.map((r) => r.slug));
    expect(await enumValues("story_status")).toEqual([...STORY_STATUSES]);
    expect(await enumValues("souvenir_type")).toEqual([...SOUVENIR_TYPES]);
    expect(await enumValues("event_type")).toEqual([...EVENT_TYPES]);
  });

  it("creates a profile with the default notification settings for every new user", async () => {
    const userId = await createUser(db);
    const res = await db.query<{ quiet_start: string; quiet_end: string; max_per_day: number; is_admin: boolean }>(
      `select quiet_start::text, quiet_end::text, max_per_day, is_admin from public.profiles where user_id = $1`,
      [userId],
    );
    expect(res.rows).toEqual([
      { quiet_start: "22:00:00", quiet_end: "08:00:00", max_per_day: 3, is_admin: false },
    ]);
  });

  it("keeps follower counts in step with follows", async () => {
    const story = await createStory(db);
    const [a, b] = [await createUser(db), await createUser(db)];
    await db.query(`insert into public.follows (user_id, story_id) values ($1, $3), ($2, $3)`, [a, b, story]);
    await db.query(`delete from public.follows where user_id = $1`, [a]);
    const res = await db.query<{ follower_count: number }>(
      `select follower_count from public.stories where id = $1`,
      [story],
    );
    expect(res.rows[0].follower_count).toBe(1);
  });

  it("keeps article counts in step when articles join, move and leave stories", async () => {
    const s1 = await createStory(db);
    const s2 = await createStory(db);
    const ins = await db.query<{ id: number }>(
      `insert into public.articles (url, outlet, title, story_id)
       values ('https://example.org/a', 'example.org', 'A', $1),
              ('https://example.org/b', 'example.org', 'B', $1)
       returning id`,
      [s1],
    );
    await db.query(`update public.articles set story_id = $1 where id = $2`, [s2, ins.rows[0].id]);
    await db.query(`delete from public.articles where id = $1`, [ins.rows[1].id]);
    const res = await db.query<{ id: number; article_count: number }>(
      `select id, article_count from public.stories where id in ($1, $2) order by id`,
      [s1, s2],
    );
    expect(res.rows.map((r) => r.article_count)).toEqual([0, 1]);
  });

  it("scores predictions with the Brier score", async () => {
    const res = await db.query<{ right: number; wrong: number; void: number | null }>(
      `select
         round(public.prediction_brier('yes', 0.85, 'yes')::numeric, 4)::float as right,
         round(public.prediction_brier('yes', 0.85, 'no')::numeric, 4)::float as wrong,
         public.prediction_brier('no', 0.55, 'void') as void`,
    );
    expect(res.rows[0]).toEqual({ right: 0.0225, wrong: 0.7225, void: null });
  });

  it("only accepts the five-step confidence scale", async () => {
    const story = await createStory(db);
    const user = await createUser(db);
    const q = await db.query<{ id: number }>(
      `insert into public.questions (story_id, text, yes_rule, no_rule, deciding_source, lock_at, deadline)
       values ($1, 'Will it open?', 'Opens', 'Does not open', 'Local paper', now() + interval '1 day', now() + interval '2 days')
       returning id`,
      [story],
    );
    await expect(
      db.query(
        `insert into public.prediction_answers (user_id, question_id, choice, probability) values ($1, $2, 'yes', 0.5)`,
        [user, q.rows[0].id],
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("allows only one active model version", async () => {
    await db.query(`insert into public.model_versions (version, training_size, active) values ('v1', 100, true)`);
    await expect(
      db.query(`insert into public.model_versions (version, training_size, active) values ('v2', 100, true)`),
    ).rejects.toThrow(/duplicate key/);
  });

  it("requires ISO-style two-letter country codes", async () => {
    await expect(createStory(db, { country: "ke" })).rejects.toThrow(/country_code/);
  });

  it("finds the closest story centroid by cosine distance", async () => {
    const near = await createStory(db, { title: "near" });
    const far = await createStory(db, { title: "far" });
    const vec = (first: number) => `[${[first, ...Array(383).fill(0.01)].join(",")}]`;
    await db.query(
      `insert into public.story_centroids (story_id, centroid) values ($1, $2::extensions.halfvec), ($3, $4::extensions.halfvec)`,
      [near, vec(1), far, vec(-1)],
    );
    const res = await db.query<{ story_id: number }>(
      `select story_id from public.story_centroids
       order by centroid operator(extensions.<=>) $1::extensions.halfvec limit 1`,
      [vec(0.9)],
    );
    expect(res.rows[0].story_id).toBe(near);
  });

  it("starts every paid feature switched off", async () => {
    const res = await db.query<{ n: number }>(
      `select count(*)::int as n from public.feature_switches where enabled or monthly_cap_usd > 0`,
    );
    expect(res.rows[0].n).toBe(0);
  });
});
