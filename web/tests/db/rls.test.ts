import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createStory, createUser, freshDatabase } from "./harness";

let db: PGlite;
let alice: string;
let bob: string;
let openStory: number;
let closedStory: number;

const PERMISSION = /permission denied|row-level security/;

beforeAll(async () => {
  db = await freshDatabase();
  alice = await createUser(db);
  bob = await createUser(db, { anonymous: false });
  openStory = await createStory(db, { title: "Clinic opens", country: "KE" });
  closedStory = await createStory(db, { title: "Duplicate", country: "FR", status: "closed" });
});

afterAll(async () => {
  await db.close();
});

const count = async (sql: string, params: unknown[] = []) =>
  (await db.query<{ n: number }>(`select count(*)::int as n from (${sql}) t`, params)).rows[0].n;

describe("public content", () => {
  it("shows visible stories to visitors without a session, but not closed ones", async () => {
    const ids = await as(db, "anon", null, async () =>
      (await db.query<{ id: number }>(`select id from public.stories order by id`)).rows.map((r) => r.id),
    );
    expect(ids).toContain(openStory);
    expect(ids).not.toContain(closedStory);
  });

  it("shows only good-news articles that belong to a visible story", async () => {
    await db.query(
      `insert into public.articles (url, outlet, title, story_id, is_good_news) values
         ('https://news.example/1', 'news.example', 'In a story', $1, true),
         ('https://news.example/2', 'news.example', 'Rejected', $1, false),
         ('https://news.example/3', 'news.example', 'No story', null, true),
         ('https://news.example/4', 'news.example', 'Closed story', $2, true)`,
      [openStory, closedStory],
    );
    const titles = await as(db, "anon", null, async () =>
      (await db.query<{ title: string }>(`select title from public.articles`)).rows.map((r) => r.title),
    );
    expect(titles).toEqual(["In a story"]);
  });

  it("shows only approved support links", async () => {
    await db.query(
      `insert into public.support_links (story_id, organization, url, status) values
         ($1, 'Approved org', 'https://approved.example', 'approved'),
         ($1, 'Pending org', 'https://pending.example', 'pending')`,
      [openStory],
    );
    const orgs = await as(db, "anon", null, async () =>
      (await db.query<{ organization: string }>(`select organization from public.support_links`)).rows.map(
        (r) => r.organization,
      ),
    );
    expect(orgs).toEqual(["Approved org"]);
  });

  it("keeps pipeline, model and admin tables private", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      for (const table of [
        "labels",
        "pipeline_runs",
        "pipeline_state",
        "feature_switches",
        "model_versions",
        "article_embeddings",
        "story_centroids",
      ]) {
        await expect(
          as(db, role, alice, () => db.query(`select * from public.${table}`)),
          `${role} reading ${table}`,
        ).rejects.toThrow(PERMISSION);
      }
    }
  });

  it("lets no one without a session write anything", async () => {
    await expect(
      as(db, "anon", null, () => db.query(`insert into public.follows (user_id, story_id) values ($1, $2)`, [alice, openStory])),
    ).rejects.toThrow(PERMISSION);
    await expect(
      as(db, "anon", null, () => db.query(`update public.stories set title = 'x'`)),
    ).rejects.toThrow(PERMISSION);
  });

  it("does not let signed-in users edit stories", async () => {
    await expect(
      as(db, "authenticated", alice, () => db.query(`update public.stories set status = 'resolved'`)),
    ).rejects.toThrow(PERMISSION);
  });

  it("keeps tables created by later migrations private until granted", async () => {
    await db.exec(`create table public.later_table (id int); alter table public.later_table enable row level security;`);
    await expect(as(db, "anon", null, () => db.query(`select * from public.later_table`))).rejects.toThrow(PERMISSION);
    await db.exec(`drop table public.later_table`);
  });
});

describe("follows", () => {
  it("lets a user follow a story (user id filled in from the session) and see only their own follows", async () => {
    await as(db, "authenticated", alice, () => db.query(`insert into public.follows (story_id) values ($1)`, [openStory]));
    const aliceSees = await as(db, "authenticated", alice, () => count(`select * from public.follows`));
    const bobSees = await as(db, "authenticated", bob, () => count(`select * from public.follows`));
    expect(aliceSees).toBe(1);
    expect(bobSees).toBe(0);
  });

  it("refuses follows made on someone else's behalf", async () => {
    await expect(
      as(db, "authenticated", bob, () =>
        db.query(`insert into public.follows (user_id, story_id) values ($1, $2)`, [alice, openStory]),
      ),
    ).rejects.toThrow(PERMISSION);
  });

  it("refuses follows of closed stories", async () => {
    await expect(
      as(db, "authenticated", bob, () => db.query(`insert into public.follows (story_id) values ($1)`, [closedStory])),
    ).rejects.toThrow(PERMISSION);
  });

  it("lets users mute their own follows but not anyone else's", async () => {
    await as(db, "authenticated", bob, () => db.query(`update public.follows set muted = true`));
    const muted = await db.query<{ muted: boolean }>(`select muted from public.follows where user_id = $1`, [alice]);
    expect(muted.rows[0].muted).toBe(false);
    await as(db, "authenticated", alice, () => db.query(`update public.follows set muted = true`));
    const after = await db.query<{ muted: boolean }>(`select muted from public.follows where user_id = $1`, [alice]);
    expect(after.rows[0].muted).toBe(true);
  });
});

describe("profiles", () => {
  it("lets users change their own settings", async () => {
    await as(db, "authenticated", alice, () =>
      db.query(`update public.profiles set time_zone = 'Asia/Kolkata', max_per_day = 2`),
    );
    const res = await db.query<{ time_zone: string }>(`select time_zone from public.profiles where user_id = $1`, [alice]);
    expect(res.rows[0].time_zone).toBe("Asia/Kolkata");
  });

  it("never lets users make themselves admin", async () => {
    await expect(
      as(db, "authenticated", alice, () => db.query(`update public.profiles set is_admin = true`)),
    ).rejects.toThrow(PERMISSION);
    const admin = await as(db, "authenticated", alice, async () =>
      (await db.query<{ is_admin: boolean }>(`select public.is_admin() as is_admin`)).rows[0].is_admin,
    );
    expect(admin).toBe(false);
  });

  it("reports admins correctly once the server sets the flag", async () => {
    await db.query(`update public.profiles set is_admin = true where user_id = $1`, [bob]);
    const admin = await as(db, "authenticated", bob, async () =>
      (await db.query<{ is_admin: boolean }>(`select public.is_admin() as is_admin`)).rows[0].is_admin,
    );
    expect(admin).toBe(true);
  });

  it("hides other users' profiles", async () => {
    const seen = await as(db, "authenticated", alice, () => count(`select * from public.profiles`));
    expect(seen).toBe(1);
  });
});

describe("predictions", () => {
  let openQuestion: number;
  let lockedQuestion: number;

  beforeAll(async () => {
    const lockedStory = await createStory(db, { title: "Bridge" });
    const q = await db.query<{ id: number }>(
      `insert into public.questions (story_id, text, yes_rule, no_rule, deciding_source, lock_at, deadline) values
         ($1, 'Will the clinic open by June 30?', 'Opens to patients', 'Not open', 'Ministry of Health', now() + interval '7 days', now() + interval '14 days'),
         ($2, 'Will the bridge open?', 'Opens to traffic', 'Not open', 'City council', now() - interval '1 hour', now() + interval '1 day')
       returning id`,
      [openStory, lockedStory],
    );
    [openQuestion, lockedQuestion] = q.rows.map((r) => r.id);
  });

  it("lets users answer and change their answer while the question is open", async () => {
    await as(db, "authenticated", alice, async () => {
      await db.query(`insert into public.prediction_answers (question_id, choice, probability) values ($1, 'yes', 0.75)`, [openQuestion]);
      await db.query(`update public.prediction_answers set probability = 0.95 where question_id = $1`, [openQuestion]);
    });
    const res = await db.query<{ probability: string }>(
      `select probability::text from public.prediction_answers where user_id = $1`,
      [alice],
    );
    expect(res.rows[0].probability).toBe("0.95");
  });

  it("refuses answers after the lock time", async () => {
    await expect(
      as(db, "authenticated", alice, () =>
        db.query(`insert into public.prediction_answers (question_id, choice, probability) values ($1, 'no', 0.65)`, [lockedQuestion]),
      ),
    ).rejects.toThrow(PERMISSION);
  });

  it("never lets users write their own score", async () => {
    await expect(
      as(db, "authenticated", alice, () => db.query(`update public.prediction_answers set brier_score = 0`)),
    ).rejects.toThrow(PERMISSION);
  });

  it("hides other users' answers", async () => {
    const seen = await as(db, "authenticated", bob, () => count(`select * from public.prediction_answers`));
    expect(seen).toBe(0);
  });
});

describe("house", () => {
  let souvenir: number;

  beforeAll(async () => {
    const resolved = await createStory(db, { title: "Dog adopted", status: "resolved" });
    const s = await db.query<{ id: number }>(
      `insert into public.souvenirs (story_id, type, parts) values ($1, 'dog', '{"ears":"pointed"}') returning id`,
      [resolved],
    );
    souvenir = s.rows[0].id;
    await db.query(`insert into public.house_items (user_id, souvenir_id) values ($1, $2)`, [alice, souvenir]);
  });

  it("does not let users give themselves souvenirs", async () => {
    await expect(
      as(db, "authenticated", bob, () =>
        db.query(`insert into public.house_items (user_id, souvenir_id) values ($1, $2)`, [bob, souvenir]),
      ),
    ).rejects.toThrow(PERMISSION);
  });

  it("lets users move their own souvenirs and keeps other houses private", async () => {
    await as(db, "authenticated", alice, () => db.query(`update public.house_items set spot = 'shelf-1'`));
    const res = await db.query<{ spot: string }>(`select spot from public.house_items where user_id = $1`, [alice]);
    expect(res.rows[0].spot).toBe("shelf-1");
    const bobSees = await as(db, "authenticated", bob, () => count(`select * from public.house_items`));
    expect(bobSees).toBe(0);
  });

  it("lets everyone see souvenir designs", async () => {
    const n = await as(db, "anon", null, () => count(`select * from public.souvenirs`));
    expect(n).toBeGreaterThan(0);
  });
});

describe("passport", () => {
  it("does not accept stamps written directly", async () => {
    await expect(
      as(db, "authenticated", alice, () =>
        db.query(`insert into public.passport_stamps (user_id, country) values ($1, 'NZ')`, [alice]),
      ),
    ).rejects.toThrow(PERMISSION);
  });

  it("stamps the story's country once per country and logs the stamp", async () => {
    const first = await as(db, "authenticated", alice, async () =>
      (await db.query<{ ok: boolean }>(`select public.record_story_read($1) as ok`, [openStory])).rows[0].ok,
    );
    const again = await as(db, "authenticated", alice, async () =>
      (await db.query<{ ok: boolean }>(`select public.record_story_read($1) as ok`, [openStory])).rows[0].ok,
    );
    expect([first, again]).toEqual([true, false]);
    const stamps = await as(db, "authenticated", alice, async () =>
      (await db.query<{ country: string }>(`select country from public.passport_stamps`)).rows,
    );
    expect(stamps).toEqual([{ country: "KE" }]);
    const events = await count(`select * from public.events where user_id = $1 and type = 'stamp_earned'`, [alice]);
    expect(events).toBe(1);
  });

  it("gives no stamp for closed stories or visitors without a session", async () => {
    const closed = await as(db, "authenticated", bob, async () =>
      (await db.query<{ ok: boolean }>(`select public.record_story_read($1) as ok`, [closedStory])).rows[0].ok,
    );
    expect(closed).toBe(false);
    await expect(
      as(db, "anon", null, () => db.query(`select public.record_story_read($1)`, [openStory])),
    ).rejects.toThrow(PERMISSION);
  });
});

describe("push subscriptions", () => {
  it("lets users add and see only their own devices", async () => {
    await as(db, "authenticated", alice, () =>
      db.query(`insert into public.push_subscriptions (endpoint, keys) values ($1, $2)`, [
        "https://push.example/abc",
        JSON.stringify({ p256dh: "key", auth: "secret" }),
      ]),
    );
    expect(await as(db, "authenticated", alice, () => count(`select * from public.push_subscriptions`))).toBe(1);
    expect(await as(db, "authenticated", bob, () => count(`select * from public.push_subscriptions`))).toBe(0);
  });
});

describe("events", () => {
  it("lets users log their own app events but not read them back", async () => {
    await as(db, "authenticated", alice, () =>
      db.query(`insert into public.events (type, story_id) values ('story_view', $1)`, [openStory]),
    );
    await expect(as(db, "authenticated", alice, () => db.query(`select * from public.events`))).rejects.toThrow(
      PERMISSION,
    );
  });

  it("refuses events that only the server records, and events for other users", async () => {
    await expect(
      as(db, "authenticated", alice, () => db.query(`insert into public.events (type) values ('notification_sent')`)),
    ).rejects.toThrow(PERMISSION);
    await expect(
      as(db, "authenticated", alice, () =>
        db.query(`insert into public.events (user_id, type) values ($1, 'app_open')`, [bob]),
      ),
    ).rejects.toThrow(PERMISSION);
  });
});

describe("service role", () => {
  it("can read and write everything, for the pipeline and admin server code", async () => {
    await as(db, "service_role", null, async () => {
      await db.query(`insert into public.pipeline_state (key, value) values ('last_gdelt_file', '20261218011500')`);
      await db.query(`update public.stories set status = 'developing' where id = $1`, [closedStory]);
      expect(await count(`select * from public.events`)).toBeGreaterThan(0);
    });
  });
});

describe("service role grants", () => {
  it("has full access to every table and function, including ones added later", async () => {
    await db.exec(`create table public.later_service_table (id int)`);
    const missing = await db.query<{ name: string }>(
      `select c.relname as name from pg_class c
       where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
         and not (has_table_privilege('service_role', c.oid, 'select')
              and has_table_privilege('service_role', c.oid, 'insert')
              and has_table_privilege('service_role', c.oid, 'update')
              and has_table_privilege('service_role', c.oid, 'delete'))
       union all
       select p.proname from pg_proc p
       where p.pronamespace = 'public'::regnamespace
         -- Backups reach into the sign-in data, which is nobody's business but the owner's.
         and p.proname not in ('export_accounts', 'restore_rows', 'restore_accounts')
         and not has_function_privilege('service_role', p.oid, 'execute')`,
    );
    await db.exec(`drop table public.later_service_table`);
    expect(missing.rows).toEqual([]);
  });
});

describe("account deletion", () => {
  it("removes all of a user's data when their auth user is deleted", async () => {
    const carol = await createUser(db);
    await as(db, "authenticated", carol, async () => {
      await db.query(`insert into public.follows (story_id) values ($1)`, [openStory]);
      await db.query(`insert into public.events (type) values ('app_open')`);
      await db.query(`select public.record_story_read($1)`, [openStory]);
    });
    await db.query(`delete from auth.users where id = $1`, [carol]);
    for (const table of ["profiles", "follows", "events", "passport_stamps"]) {
      expect(await count(`select * from public.${table} where user_id = $1`, [carol]), table).toBe(0);
    }
  });
});
