import { createHash } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createStory, createUser, freshDatabase } from "./harness";

let db: PGlite;
const TOKEN = "t".repeat(64);
type Backup = Record<string, Record<string, unknown>[]>;
let backup: Backup;
let ada: string;
let ben: string;

const exportAs = async (role: "anon" | "authenticated" | "service_role", token: string | null) =>
  as(db, role, null, async () => (await db.query<{ b: Backup }>(`select public.export_accounts($1) as b`, [token])).rows[0].b);
const restore = async (into: PGlite, b: unknown = backup) =>
  (await into.query<{ r: Record<string, number> }>(`select public.restore_accounts($1) as r`, [JSON.stringify(b)])).rows[0].r;

const TABLES = ["profiles", "follows", "seen_stories", "prediction_answers", "house_items", "passport_stamps", "kept_stories", "found_acorns", "good_moments", "push_subscriptions"];
const contents = async (of: PGlite) => {
  const all: Record<string, unknown> = {};
  for (const t of TABLES) all[t] = (await of.query(`select to_jsonb(t) - 'id' as row from public.${t} t order by 1`)).rows;
  all.users = (await of.query(`select id, email, raw_user_meta_data from auth.users order by id`)).rows;
  all.identities = (await of.query(`select provider_id, user_id, email from auth.identities order by 1`)).rows;
  return all;
};

beforeAll(async () => {
  db = await freshDatabase();
  await db.query(`insert into public.backup_tokens (token_hash, label) values ($1, 'test')`, [
    createHash("sha256").update(TOKEN).digest("hex"),
  ]);
  ada = await createUser(db, { anonymous: false });
  ben = await createUser(db, { anonymous: false });
  for (const [id, email] of [[ada, "ada@example.com"], [ben, "ben@example.com"]]) {
    await db.query(`update auth.users set email = $2, email_confirmed_at = now(), raw_user_meta_data = '{"full_name":"O''Neil $$ é"}' where id = $1`, [id, email]);
    await db.query(`insert into auth.identities (provider, provider_id, user_id, identity_data) values ('google', $2, $1, jsonb_build_object('email', $2::text))`, [id, email]);
  }
  const one = await createStory(db, { title: "Clinic opens" });
  const two = await createStory(db, { title: "Dog adopted", status: "resolved" });
  await createStory(db, { title: "Nobody's story" });
  await as(db, "authenticated", ada, async () => {
    await db.query(`select public.merge_follows(array[${two}, ${one}]::bigint[])`);
    await db.query(`select public.merge_seen(array[${one}]::bigint[])`);
    await db.query(`select public.merge_stamps(array[${one}]::bigint[], array[now()])`);
    await db.query(`select public.merge_keeps(array[${two}]::bigint[], array[current_date])`);
    await db.query(`select public.merge_acorns(array[current_date])`);
    await db.query(`select public.merge_moments($1)`, [
      JSON.stringify(["a", "b"].map((c) => ({ id: `${c.repeat(8)}-0000-4000-8000-000000000000`, day: "2026-12-20", text: "Soup with Ana 🥣", more: "", picture: "cocoa", look: 0, at: "2026-12-20T10:00:00Z" }))),
    ]);
    await db.query(`select public.merge_moments('[{"id":"bbbbbbbb-0000-4000-8000-000000000000","at":"2026-12-20T11:00:00Z","removed":true}]')`);
    await db.query(`update public.profiles set theme = 'dark', sounds = false, settings_at = now()`);
  });
  await db.query(`insert into public.push_subscriptions (user_id, endpoint, keys) values ($1, 'https://push.example/a', '{"p256dh":"k","auth":"s"}')`, [ada]);
  await as(db, "authenticated", ben, () => db.query(`select public.merge_follows(array[${one}]::bigint[])`));
  await db.exec(`
    insert into public.questions (story_id, text, yes_rule, no_rule, deciding_source, lock_at, deadline)
      values (${one}, 'Will it open?', 'y', 'n', 's', now() + interval '1 day', now() + interval '2 days');
    insert into public.prediction_answers (user_id, question_id, choice, probability) select '${ada}', id, 'yes', 0.75 from public.questions;
    insert into public.souvenirs (story_id, type, created_by) values (${two}, 'dog', '${ben}');
    insert into public.house_items (user_id, souvenir_id, spot) select '${ada}', id, 'shelf' from public.souvenirs;`);
  backup = await exportAs("anon", TOKEN);
});
afterAll(() => db.close());

describe("backing up accounts", () => {
  it("needs the right token, and nobody can restore through the API", async () => {
    for (const bad of [null, "", "x".repeat(64)]) await expect(exportAs("anon", bad)).rejects.toThrow(/invalid backup token/);
    await expect(exportAs("authenticated", TOKEN)).rejects.toThrow(/permission denied/);
    for (const role of ["anon", "authenticated", "service_role"] as const) {
      await expect(as(db, role, ada, () => db.query(`select public.restore_accounts('{}')`))).rejects.toThrow(/permission denied/);
    }
    for (const role of ["anon", "authenticated"] as const) {
      await expect(as(db, role, ada, () => db.query(`select * from public.backup_tokens`))).rejects.toThrow(/permission denied/);
    }
    await db.exec(`update public.backup_tokens set revoked_at = now()`);
    await expect(exportAs("anon", TOKEN)).rejects.toThrow(/invalid backup token/);
    await db.exec(`update public.backup_tokens set revoked_at = null`);
  });

  it("covers every table with a row per user, except usage events and phones", async () => {
    const tables = (
      await db.query<{ name: string }>(
        `select c.relname as name from pg_class c join pg_attribute a on a.attrelid = c.oid
         where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attname = 'user_id'`,
      )
    ).rows.map((r) => r.name);
    // Phones that want notifications sign up again by themselves the next time Goody is opened.
    expect(tables.sort()).toEqual([...TABLES, "events", "push_devices"].sort());
    for (const t of TABLES) expect(backup[t].length, t).toBeGreaterThan(0);
    expect(backup.stories.map((s) => s.title).sort()).toEqual(["Clinic opens", "Dog adopted"]);
    expect(JSON.stringify(backup)).not.toMatch(/password|_token/);
  });
});

describe("restoring accounts", () => {
  it("rebuilds everything in an empty database, and changes nothing the second time", async () => {
    const empty = await freshDatabase();
    const done = await restore(empty);
    expect(done).toMatchObject({ users: 2, identities: 2, follows: 3, profiles: 2, stories: 2 });
    expect(await contents(empty)).toEqual(await contents(db));
    expect((await empty.query(`select title, follower_count from public.stories order by id`)).rows).toEqual([
      { title: "Clinic opens", follower_count: 2 },
      { title: "Dog adopted", follower_count: 1 },
    ]);
    expect(Object.values(await restore(empty)).every((n) => n === 0)).toBe(true);
    // The next story and the 500 limit work as before.
    expect(await createStory(empty)).toBeGreaterThan(2);
    const on = await empty.query(`select tgenabled from pg_trigger where tgname = 'follows_limit'`);
    expect(on.rows).toEqual([{ tgenabled: "O" }]);
    await empty.close();
  });

  it("brings back lost rows without touching newer ones", async () => {
    const before = await contents(db);
    await db.exec(`delete from public.follows where user_id = '${ada}'; update public.profiles set theme = 'light' where user_id = '${ada}'`);
    await restore(db);
    const after = await contents(db);
    expect(after.follows).toEqual(before.follows);
    expect((await db.query(`select theme from public.profiles where user_id = '${ada}'`)).rows).toEqual([{ theme: "light" }]);
  });

  it("gives someone who signed up again their old things", async () => {
    const fresh = await freshDatabase();
    const again = await createUser(fresh, { anonymous: false });
    await fresh.query(`update auth.users set email = 'ada@example.com' where id = $1`, [again]);
    await fresh.query(`insert into auth.identities (provider, provider_id, user_id, identity_data) values ('google', 'ada@example.com', $1, '{}')`, [again]);
    const done = await restore(fresh);
    expect(done).toMatchObject({ users: 1, identities: 1, follows: 3 });
    const mine = await fresh.query(`select 1 from public.follows where user_id = '${again}'`);
    expect(mine.rows).toHaveLength(2);
    await fresh.close();
  });

  it("still restores a backup from before there were letters or a treehouse in it", async () => {
    const empty = await freshDatabase();
    const old: Partial<Backup> = { ...backup };
    for (const later of ["good_moments", "kept_stories", "found_acorns"]) delete old[later];
    expect(await restore(empty, old)).toMatchObject({ users: 2, follows: 3, good_moments: 0 });
    await empty.close();
  });

  it("refuses anything that isn't a backup", async () => {
    await expect(restore(db, { hello: 1 })).rejects.toThrow(/not a backup/);
  });
});
