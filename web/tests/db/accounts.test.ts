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
    for (const call of ["merge_follows('{1}')", "merge_seen('{1}')", "merge_stamps('{1}', '{2026-12-21}')", "merge_moments('[]')", "merge_keeps('{1}', '{2026-12-24}')", "merge_acorns('{2026-12-24}')", "delete_my_account()"]) {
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

describe("the treehouse", () => {
  const keep = (user: string, list: [story: number, day: string][]) =>
    asUser(user, `select public.merge_keeps(${ids(list.map(([s]) => s))}, array[${list.map(([, d]) => `'${d}'`).join()}]::date[])`);
  const keeps = async (user: string) =>
    ((await asUser(user, `select story_id, kept_on::text from public.kept_stories order by added_at desc`)).rows as { story_id: number; kept_on: string }[]).map((r) => [r.story_id, r.kept_on]);
  const acorns = async (user: string) =>
    ((await asUser(user, `select day::text from public.found_acorns order by day`)).rows as { day: string }[]).map((r) => r.day);
  let hal: string;
  let ivy: string;
  beforeAll(async () => {
    hal = await createUser(db, { anonymous: false });
    ivy = await createUser(db, { anonymous: false });
    await db.query(`update public.stories set first_seen_at = '2026-12-01' where id = any($1)`, [stories]);
  });

  it("keeps the order and the earliest day, and skips what is gone", async () => {
    await keep(hal, [[stories[2], "2026-12-12"], [stories[0], "2026-12-10"], [closed, "2026-12-10"], [999999, "2026-12-10"], [stories[2], "2026-12-13"]]);
    expect(await keeps(hal)).toEqual([[stories[2], "2026-12-12"], [stories[0], "2026-12-10"]]);
    await keep(hal, [[stories[0], "2026-12-11"], [stories[2], "2026-12-05"]]);
    expect(await keeps(hal)).toEqual([[stories[2], "2026-12-05"], [stories[0], "2026-12-10"]]);
    await keep(ivy, [[stories[0], "2020-01-01"], [stories[1], "2099-01-01"]]);
    const [[, early], [, late]] = await keeps(ivy);
    expect(early).toBe("2026-11-30");
    expect(new Date(late as string).getTime()).toBeLessThan(Date.now() + 2 * 86_400_000);
  });

  it("can be taken out by its reader only", async () => {
    await asUser(ivy, `delete from public.kept_stories where story_id = ${stories[2]}`);
    expect(await keeps(hal)).toHaveLength(2);
    await asUser(hal, `delete from public.kept_stories where story_id = ${stories[2]}`);
    expect(await keeps(hal)).toEqual([[stories[0], "2026-12-10"]]);
    for (const sql of [
      `insert into public.kept_stories (user_id, story_id, kept_on) values ('${hal}', ${stories[1]}, '2026-12-10')`,
      `update public.kept_stories set kept_on = '2026-12-02'`,
      `insert into public.found_acorns (user_id, day) values ('${hal}', '2026-12-10')`,
      `delete from public.found_acorns`,
    ]) {
      await expect(asUser(hal, sql), sql).rejects.toThrow(PERMISSION);
    }
  });

  it("counts an acorn once a day, whichever device found it", async () => {
    await asUser(hal, `select public.merge_acorns('{2026-12-24,2026-12-22,2026-12-24,2019-01-01,2099-01-01}')`);
    await asUser(hal, `select public.merge_acorns('{2026-12-22}')`);
    expect(await acorns(hal)).toEqual(["2026-12-22", "2026-12-24"]);
    expect(await acorns(ivy)).toEqual([]);
  });

  it("has room for 500 stories", async () => {
    await expect(asUser(hal, `select public.merge_keeps(array(select generate_series(1, 501))::bigint[], array_fill(current_date, array[501]))`)).rejects.toThrow(/too many/);
    await expect(asUser(hal, `select public.merge_keeps('{1,2}', array[current_date])`)).rejects.toThrow(/needs a day/);
    const jo = await createUser(db, { anonymous: false });
    await db.query(`insert into public.stories (title, category) select 'Many ' || n, 'community' from generate_series(1, 505) n`);
    await db.query(`insert into public.kept_stories (user_id, story_id, kept_on) select '${jo}', id, '2026-12-20' from public.stories where title like 'Many %' order by id limit 499`);
    await keep(jo, [[stories[0], "2026-12-20"], [stories[1], "2026-12-20"]]);
    const list = await keeps(jo);
    expect(list).toHaveLength(500);
    expect(list.map(([id]) => id)).toContain(stories[0]);
    expect(list.map(([id]) => id)).not.toContain(stories[1]);
  });
});

describe("letters in the jar", () => {
  type Row = { id: string; text: string | null; day: string | null; look: number | null; changed_at: Date; removed: boolean };
  const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const letter = (n: number, at: string, some: object = {}) => ({ id: uuid(n), day: "2026-12-20", text: `Letter ${n}`, more: "", picture: "cocoa", look: n, at, ...some });
  const merge = (user: string, list: unknown) =>
    as(db, "authenticated", user, () => db.query(`select public.merge_moments($1)`, [JSON.stringify(list)]));
  const jar = async (user: string) =>
    (await asUser(user, `select id, text, day::text, look, changed_at, removed from public.good_moments order by id`)).rows as Row[];
  let fay: string;
  let gus: string;
  beforeAll(async () => {
    fay = await createUser(db, { anonymous: false });
    gus = await createUser(db, { anonymous: false });
  });

  it("are read by their writer only, and by no other key", async () => {
    await merge(fay, [letter(1, "2026-12-20T10:00:00Z", { text: "It's “good” 🥣 \\ \"quoted\"" })]);
    expect((await jar(fay)).map((r) => [r.text, r.day])).toEqual([["It's “good” 🥣 \\ \"quoted\"", "2026-12-20"]]);
    expect(await jar(gus)).toEqual([]);
    for (const role of ["anon", "service_role"] as const) {
      await expect(as(db, role, fay, () => db.query(`select * from public.good_moments`)), role).rejects.toThrow(PERMISSION);
      await expect(as(db, role, fay, () => db.query(`select public.merge_moments('[]')`)), role).rejects.toThrow(PERMISSION);
    }
    for (const sql of [
      `insert into public.good_moments (user_id, id, changed_at, removed) values ('${fay}', '${uuid(9)}', now(), true)`,
      `update public.good_moments set text = 'x'`,
      `delete from public.good_moments`,
    ]) {
      await expect(asUser(fay, sql), sql).rejects.toThrow(PERMISSION);
    }
  });

  it("with the same id in two accounts are two letters", async () => {
    await merge(gus, [letter(1, "2026-12-21T00:00:00Z", { text: "Gus", user_id: fay })]);
    await merge(gus, [{ id: uuid(1), at: "2026-12-21T01:00:00Z", removed: true, user_id: fay }]);
    expect((await jar(fay)).map((r) => r.removed)).toEqual([false]);
    expect((await jar(gus)).map((r) => r.removed)).toEqual([true]);
  });

  it("keep the latest change, whichever device reports first or twice", async () => {
    await merge(fay, [letter(2, "2026-12-20T12:00:00Z", { text: "Newer" })]);
    await merge(fay, [letter(2, "2026-12-20T11:00:00Z", { text: "Older" })]);
    await merge(fay, [letter(2, "2026-12-20T12:00:00Z", { text: "Same time" })]);
    expect((await jar(fay))[1].text).toBe("Newer");
    await merge(fay, [letter(2, "2026-12-20T13:00:00Z", { text: "A" }), letter(2, "2026-12-20T14:00:00Z", { text: "B" })]);
    expect((await jar(fay))[1].text).toBe("B");
  });

  it("leave none of their words when taken out, and stay out unless written again later", async () => {
    await merge(fay, [{ ...letter(2, "2026-12-20T15:00:00Z"), removed: true }]);
    await merge(fay, [letter(2, "2026-12-20T14:30:00Z")]);
    const row = (await db.query(`select day, text, more, picture, look, removed from public.good_moments where user_id = '${fay}' and id = '${uuid(2)}'`)).rows;
    expect(row).toEqual([{ day: null, text: null, more: null, picture: null, look: null, removed: true }]);
    await merge(fay, [{ id: uuid(3), at: "2026-12-20T15:00:00Z", removed: true }]); // never got here
    expect(await jar(fay)).toHaveLength(2);
    await merge(fay, [letter(2, "2026-12-20T16:00:00Z", { text: "Back" })]);
    expect((await jar(fay))[1]).toMatchObject({ text: "Back", removed: false });
  });

  it("can't claim a time in the future", async () => {
    await merge(gus, [letter(4, "2099-01-01T00:00:00Z")]);
    expect((await jar(gus)).at(-1)!.changed_at.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
    await new Promise((r) => setTimeout(r, 5));
    await merge(gus, [letter(4, "2099-01-01T00:00:00Z", { text: "Changed" })]);
    expect((await jar(gus)).at(-1)!.text).toBe("Changed");
  });

  it("refuse what no letter can be, and then save none of that request", async () => {
    const at = "2026-12-20T10:00:00Z";
    for (const bad of [{ text: "" }, { text: "x".repeat(111) }, { more: "x".repeat(71) }, { picture: "../x" }, { look: -1 }, { day: null }, { text: null }, { at: null }]) {
      await expect(merge(gus, [letter(20, at), letter(21, at, bad)]), JSON.stringify(bad)).rejects.toThrow(/check|null/);
    }
    await expect(merge(gus, { a: 1 })).rejects.toThrow(/not a list/);
    await expect(merge(gus, null)).rejects.toThrow(/not a list/);
    expect((await jar(gus)).some((r) => r.id === uuid(20))).toBe(false);
  });

  it("are at most 500 in one request and 10,000 in all", async () => {
    const at = "2026-12-20T10:00:00Z";
    await expect(merge(gus, Array.from({ length: 501 }, (_, i) => letter(i, at)))).rejects.toThrow(/too many/);
    await db.query(`insert into public.good_moments (user_id, id, changed_at, removed) select $1, gen_random_uuid(), now(), true from generate_series(1, 9998)`, [gus]);
    await expect(merge(gus, [letter(30, at)])).rejects.toThrow(/too many/);
    await merge(gus, [letter(4, "2099-01-01T00:00:00Z", { text: "Still works" })]);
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
    await asUser(alice, `select public.merge_moments('[{"id":"00000000-0000-4000-8000-000000000001","day":"2026-12-20","text":"Mine","more":"","picture":"cocoa","look":0,"at":"2026-12-20"}]')`);
    expect(tables).toEqual(expect.arrayContaining(["follows", "good_moments", "profiles", "push_subscriptions", "seen_stories"]));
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
    await db.query(`insert into public.push_subscriptions (user_id, endpoint, keys) values ($1, 'https://push.example/a', '{"p256dh":"k","auth":"s"}')`, [alice]);
    await db.query(`insert into public.events (user_id, type) values ($1, 'app_open')`, [alice]);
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
