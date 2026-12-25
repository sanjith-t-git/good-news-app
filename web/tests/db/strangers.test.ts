import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createStory, createUser, freshDatabase } from "./harness";

// One reader tries to get at another's things, in every way the API allows. The tables and functions are
// found in the database itself, so a new one can't be missed.

let db: PGlite;
let ann: string;
let eve: string;
let tables: string[];

beforeAll(async () => {
  db = await freshDatabase();
  ann = await createUser(db, { anonymous: false });
  eve = await createUser(db, { anonymous: false });
  const story = await createStory(db, { country: "KE" });
  const done = await createStory(db, { status: "resolved" });
  await as(db, "authenticated", ann, async () => {
    await db.query(`select public.merge_follows(array[${story}]::bigint[])`);
    await db.query(`select public.merge_seen(array[${story}]::bigint[])`);
    await db.query(`select public.merge_stamps(array[${story}]::bigint[], array[now()])`);
    await db.query(`select public.merge_keeps(array[${done}]::bigint[], array[current_date])`);
    await db.query(`select public.merge_acorns(array[current_date])`);
    await db.query(`select public.merge_moments($1)`, [
      JSON.stringify([{ id: "aaaaaaaa-0000-4000-8000-000000000000", day: "2026-12-20", text: "Only mine", more: "", picture: "cocoa", look: 0, at: "2026-12-20T10:00:00Z" }]),
    ]);
  });
  await db.exec(`
    insert into public.events (user_id, type) values ('${ann}', 'app_open');
    insert into public.push_subscriptions (user_id, endpoint, keys) values ('${ann}', 'https://push.example/a', '{"p256dh":"k","auth":"s"}');
    insert into public.push_devices (user_id, endpoint, p256dh, auth) values ('${ann}', 'https://fcm.googleapis.com/x', repeat('k', 87), repeat('s', 22));
    insert into public.questions (story_id, text, yes_rule, no_rule, deciding_source, lock_at, deadline)
      values (${story}, 'Will it open?', 'y', 'n', 's', now() + interval '1 day', now() + interval '2 days');
    insert into public.prediction_answers (user_id, question_id, choice, probability) select '${ann}', id, 'yes', 0.75 from public.questions;
    insert into public.souvenirs (story_id, type) values (${done}, 'dog');
    insert into public.house_items (user_id, souvenir_id) select '${ann}', id from public.souvenirs;`);
  tables = (
    await db.query<{ name: string }>(
      `select c.relname as name from pg_class c join pg_attribute a on a.attrelid = c.oid
       where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attname = 'user_id' order by 1`,
    )
  ).rows.map((r) => r.name);
});
afterAll(() => db.close());

const everything = async () => {
  const all: Record<string, unknown> = {};
  for (const t of tables) all[t] = (await db.query(`select to_jsonb(t) as row from public.${t} t where user_id = '${ann}'`)).rows;
  return all;
};
/** What an attempt gave back. Being refused counts as nothing. */
const attempt = async (role: "anon" | "authenticated", user: string | null, sql: string) => {
  try {
    return (await as(db, role, user, () => db.query(sql))).rows;
  } catch {
    return [];
  }
};

describe("another reader's things", () => {
  it("exist in every table with a row per reader", async () => {
    for (const [name, rows] of Object.entries(await everything())) expect(rows, name).not.toEqual([]);
  });

  it("can't be read, changed, erased or added to, by a stranger or by someone else who is signed in", async () => {
    const before = await everything();
    const columns = (
      await db.query<{ t: string; c: string }>(
        `select c.relname as t, a.attname as c from pg_class c join pg_attribute a on a.attrelid = c.oid
         where c.relname = any($1) and c.relnamespace = 'public'::regnamespace and a.attnum > 0 and not a.attisdropped`,
        [tables],
      )
    ).rows;
    for (const [role, user] of [["anon", null], ["authenticated", eve], ["authenticated", null]] as const) {
      for (const t of tables) expect(await attempt(role, user, `select user_id from public.${t} where user_id = '${ann}'`), t).toEqual([]);
      for (const { t, c } of columns) {
        expect(await attempt(role, user, `select ${c} from public.${t} where user_id = '${ann}'`), `${t}.${c}`).toEqual([]);
        await attempt(role, user, `update public.${t} set ${c} = ${c} where user_id = '${ann}'`);
        await attempt(role, user, `update public.${t} set ${c} = null where user_id = '${ann}'`);
      }
      for (const t of tables) {
        await attempt(role, user, `update public.${t} set user_id = '${eve}' where user_id = '${ann}'`);
        await attempt(role, user, `delete from public.${t} where user_id = '${ann}'`);
        await attempt(role, user, `delete from public.${t}`);
        await attempt(role, user, `insert into public.${t} (user_id) values ('${ann}')`);
        await attempt(role, user, `truncate public.${t}`);
      }
      await attempt(role, user, `delete from auth.users`);
    }
    expect(await everything()).toEqual(before);
  });

  it("can't become someone else's by moving one's own rows to them", async () => {
    const mine = await everything();
    for (const t of tables) await attempt("authenticated", eve, `update public.${t} set user_id = '${ann}'`);
    await attempt("authenticated", eve, `update public.profiles set is_admin = true`);
    expect(await everything()).toEqual(mine);
    expect((await db.query(`select 1 from public.profiles where is_admin`)).rows).toEqual([]);
  });
});

describe("the database's own doors", () => {
  it("are locked on every table: row rules are on, and no rule is open to all for a table with readers in it", async () => {
    const open = await db.query(
      `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity`,
    );
    expect(open.rows).toEqual([]);
    const loose = await db.query(
      `select tablename, policyname from pg_policies where schemaname = 'public' and tablename = any($1)
       and coalesce(qual, '') !~ 'uid' and coalesce(with_check, '') !~ 'uid'`,
      [tables],
    );
    expect(loose.rows).toEqual([]);
    const views = await db.query(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm')`);
    expect(views.rows, "a view would go around the row rules").toEqual([]);
  });

  it("name where they look things up, in every function that runs with more rights than its caller", async () => {
    const res = await db.query(
      `select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
       and not coalesce(p.proconfig, '{}') @> array['search_path=""']`,
    );
    expect(res.rows).toEqual([]);
  });

  it("don't build queries out of text, except the one that puts backups back", async () => {
    const res = await db.query<{ proname: string }>(
      `select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prolang = (select oid from pg_language where lanname = 'plpgsql')
       and p.prosrc ~* '\\mexecute\\M' order by 1`,
    );
    expect(res.rows.map((r) => r.proname)).toEqual(["restore_accounts", "restore_rows"]);
  });
});
