import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createStory, createUser, freshDatabase } from "./harness";

let db: PGlite;
let alice: string;
let bob: string;
const stories: number[] = [];
let closed: number;
const PERMISSION = /permission denied|row-level security|not signed in/;

beforeAll(async () => {
  db = await freshDatabase();
  alice = await createUser(db, { anonymous: false });
  bob = await createUser(db, { anonymous: false });
  for (let i = 0; i < 4; i++) stories.push(await createStory(db, { title: `Story ${i}` }));
  closed = await createStory(db, { status: "closed" });
});
afterAll(() => db.close());

const ids = (list: number[]) => `array[${list.join()}]::bigint[]`;
const asUser = (user: string, sql: string) => as(db, "authenticated", user, () => db.query(sql));
const follows = async (user: string) =>
  ((await asUser(user, `select story_id from public.follows order by followed_at desc`)).rows as { story_id: number }[]).map((r) => r.story_id);
const seen = async (user: string) =>
  ((await asUser(user, `select story_id from public.seen_stories order by seen_at`)).rows as { story_id: number }[]).map((r) => r.story_id);

/** Every table with a row per user, found in the database itself so that a new one can't be missed. */
const userTables = async () =>
  (
    await db.query<{ name: string }>(
      `select c.relname as name from pg_class c join pg_attribute a on a.attrelid = c.oid
       where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attname = 'user_id'
       order by 1`,
    )
  ).rows.map((r) => r.name);

describe("moving what a device has into an account", () => {
  it("keeps the order, skips repeats and stories that are gone, and is safe to run twice", async () => {
    const list = [stories[2], stories[0], stories[2], closed, 999999];
    await asUser(alice, `select public.merge_follows(${ids(list)})`);
    await asUser(alice, `select public.merge_follows(${ids(list)})`);
    expect(await follows(alice)).toEqual([stories[2], stories[0]]);
    await asUser(alice, `select public.merge_seen(${ids([stories[1], stories[3], 999999])})`);
    await asUser(alice, `select public.merge_seen(${ids([stories[3]])})`);
    expect(await seen(alice)).toEqual([stories[1], stories[3]]);
  });

  it("leaves everyone else's lists alone", async () => {
    expect(await follows(bob)).toEqual([]);
    expect(await seen(bob)).toEqual([]);
    await asUser(bob, `select public.merge_follows(${ids([stories[3]])})`);
    expect(await follows(bob)).toEqual([stories[3]]);
    expect(await follows(alice)).toEqual([stories[2], stories[0]]);
  });

  it("refuses visitors, long lists, and rows written around the functions", async () => {
    for (const call of ["merge_follows('{1}')", "merge_seen('{1}')", "merge_stamps('{1}', '{2026-12-21}')", "delete_my_account()"]) {
      await expect(as(db, "anon", null, () => db.query(`select public.${call}`)), call).rejects.toThrow(PERMISSION);
      await expect(as(db, "authenticated", null, () => db.query(`select public.${call}`)), call).rejects.toThrow(PERMISSION);
    }
    const long = ids(Array.from({ length: 2001 }, (_, i) => i));
    await expect(asUser(alice, `select public.merge_follows(${long})`)).rejects.toThrow(/too many/);
    await expect(asUser(alice, `select public.merge_seen(${long})`)).rejects.toThrow(/too many/);
    await expect(
      asUser(bob, `insert into public.seen_stories (user_id, story_id) values ('${alice}', ${stories[0]})`),
    ).rejects.toThrow(PERMISSION);
    await expect(asUser(bob, `delete from public.seen_stories`)).rejects.toThrow(PERMISSION);
    await expect(
      asUser(bob, `insert into public.follows (story_id, followed_at) values (${stories[0]}, now())`),
    ).rejects.toThrow(PERMISSION);
  });

  it("stops at 500 follows and keeps the latest 2000 seen", async () => {
    const carol = await createUser(db, { anonymous: false });
    const many = (
      await db.query<{ id: number }>(
        `insert into public.stories (title) select 'Many ' || n from generate_series(1, 2100) n returning id`,
      )
    ).rows.map((r) => r.id);
    await asUser(carol, `select public.merge_follows(${ids(many.slice(0, 499))})`);
    await asUser(carol, `select public.merge_follows(${ids(many.slice(499, 520))})`);
    expect(await follows(carol)).toHaveLength(500);
    await expect(asUser(carol, `insert into public.follows (story_id) values (${many[600]})`)).rejects.toThrow(/too many/);
    await asUser(carol, `select public.merge_seen(${ids(many.slice(0, 1500))})`);
    await asUser(carol, `select public.merge_seen(${ids(many.slice(1500))})`);
    expect(await seen(carol)).toEqual(many.slice(100));
    expect(await seen(alice)).toHaveLength(2);
  });
});

describe("passport stamps", () => {
  const merge = (user: string, list: [story: number, at: string][]) =>
    asUser(user, `select public.merge_stamps(${ids(list.map(([s]) => s))}, array[${list.map(([, at]) => `'${at}'`).join()}]::timestamptz[])`);
  const passport = async (user: string) =>
    (await asUser(user, `select country, first_story_id, stamped_at from public.passport_stamps order by country`)).rows as {
      country: string;
      first_story_id: number;
      stamped_at: Date;
    }[];
  let dana: string;
  let kenya: number[];
  let japan: number;
  let nowhere: number;
  beforeAll(async () => {
    dana = await createUser(db, { anonymous: false });
    kenya = [await createStory(db, { country: "KE" }), await createStory(db, { country: "KE" })];
    japan = await createStory(db, { country: "JP" });
    nowhere = await createStory(db);
    await db.query(`update public.stories set country = null where id = $1`, [nowhere]);
    await db.query(`update public.stories set first_seen_at = '2026-12-01' where id = any($1)`, [[...kenya, japan, nowhere]]);
  });

  it("keep the earliest story of each country, whichever device reports first", async () => {
    await merge(dana, [[kenya[0], "2026-12-10"], [japan, "2026-12-12"], [nowhere, "2026-12-12"], [closed, "2026-12-12"], [999999, "2026-12-12"]]);
    await merge(dana, [[kenya[1], "2026-12-05"], [kenya[0], "2026-12-07"]]);
    await merge(dana, [[kenya[0], "2026-12-20"]]);
    const got = await passport(dana);
    expect(got.map((s) => [s.country, s.first_story_id, s.stamped_at.toISOString().slice(0, 10)])).toEqual([
      ["JP", japan, "2026-12-12"],
      ["KE", kenya[1], "2026-12-05"],
    ]);
    expect(await passport(bob)).toEqual([]);
  });

  it("can't be from before the story or from the future", async () => {
    const eve = await createUser(db, { anonymous: false });
    await merge(eve, [[kenya[0], "2020-01-01"], [japan, "2099-01-01"]]);
    const [jp, ke] = await passport(eve);
    expect(ke.stamped_at.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(jp.stamped_at.getTime()).toBeLessThan(new Date("2098-01-01").getTime());
  });

  it("refuse lists that are too long or don't match", async () => {
    await expect(asUser(dana, `select public.merge_stamps(array(select generate_series(1, 301))::bigint[], array_fill(now(), array[301]))`)).rejects.toThrow(/too many/);
    await expect(asUser(dana, `select public.merge_stamps('{1,2}', array[now()])`)).rejects.toThrow(/needs a time/);
  });
});

describe("settings", () => {
  it("belong to one reader, and only known themes are taken", async () => {
    await asUser(alice, `update public.profiles set sounds = false, theme = 'dark', settings_at = now()`);
    const rows = (await db.query(`select user_id, sounds, theme from public.profiles where user_id in ('${alice}', '${bob}') order by sounds`)).rows;
    expect(rows).toEqual([
      { user_id: alice, sounds: false, theme: "dark" },
      { user_id: bob, sounds: true, theme: "system" },
    ]);
    await expect(asUser(alice, `update public.profiles set theme = 'pink'`)).rejects.toThrow(/check/);
  });
});

describe("two accounts", () => {
  it("never read, change or delete each other's rows, in any table", async () => {
    const tables = await userTables();
    expect(tables).toEqual(expect.arrayContaining(["follows", "profiles", "push_subscriptions", "seen_stories"]));
    const everything = async () =>
      JSON.stringify(
        await Promise.all(
          tables.map(async (t) => (await db.query(`select * from public.${t} where user_id = '${alice}' order by 1, 2`)).rows),
        ),
      );
    const before = await everything();
    for (const t of tables) {
      for (const [role, user] of [["authenticated", bob], ["anon", null]] as const) {
        const other = `where user_id = '${alice}'`;
        const tries = [`select * from public.${t} ${other}`, `delete from public.${t} ${other}`, `update public.${t} set user_id = '${bob}' ${other}`];
        for (const sql of tries) {
          const got = await as(db, role, user, () => db.query(sql)).then((r) => r.rows.length + (r.affectedRows ?? 0), (e: Error) => {
            expect(e.message).toMatch(PERMISSION);
            return 0;
          });
          expect(got, `${role}: ${sql}`).toBe(0);
        }
      }
    }
    expect(await everything()).toBe(before);
  });

  it("deleting an account erases all of it, and nothing of anyone else's", async () => {
    await asUser(alice, `insert into public.push_subscriptions (endpoint, keys) values ('https://push.example/a', '{"p256dh":"k","auth":"s"}')`);
    await asUser(alice, `insert into public.events (type) values ('app_open')`);
    for (const id of [alice, bob]) {
      await db.query(`insert into auth.audit_log_entries (payload) values ($1)`, [JSON.stringify({ actor_id: id })]);
    }
    const bobs = await follows(bob);
    await asUser(alice, `select public.delete_my_account()`);
    for (const t of await userTables()) {
      const left = (await db.query(`select 1 from public.${t} where user_id = '${alice}'`)).rows;
      expect(left, t).toEqual([]);
    }
    expect((await db.query(`select 1 from auth.users where id = '${alice}'`)).rows).toEqual([]);
    expect((await db.query(`select payload ->> 'actor_id' as who from auth.audit_log_entries`)).rows).toEqual([{ who: bob }]);
    expect(await follows(bob)).toEqual(bobs);
    expect((await db.query(`select 1 from auth.users where id = '${bob}'`)).rows).toHaveLength(1);
  });
});
