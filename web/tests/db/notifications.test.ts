import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, createStory, createUser, freshDatabase, type Role } from "./harness";

let db: PGlite;
const KEY = "B".repeat(87);
const SECRET = "s".repeat(22);
const at = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;
const NOON = "2027-03-10T12:00:00Z";
const before = (minutes: number, from = NOON) => new Date(Date.parse(from) - minutes * 60_000).toISOString();

type Save = { stories?: number[]; zone?: string; quiet?: [number, number]; max?: number; secret?: string; who?: string | null; endpoint?: string; key?: string };
const save = (name: string, { stories = [], zone = "UTC", quiet = [22, 8], max = 3, secret = SECRET, who = null, endpoint, key = KEY }: Save = {}) =>
  as(db, who ? "authenticated" : "anon", who, () =>
    db.query(`select public.save_push_device($1, $2, $3, $4, $5, $6, $7, $8)`, [endpoint ?? at(name), key, secret, stories, zone, ...quiet, max]),
  );
/** Followed long before any news in these tests. */
const early = () => db.query(`update public.push_follows set news_after = '2027-01-01'`);
const news = async (story: number, when: string, text = "It moved", status = "approved") =>
  db.query(
    `insert into public.story_updates (story_id, article_ids, update_text, review_status, reviewed_at)
     values ($1, '{1}', $2, $3::public.review_status, $4)`,
    [story, text, status, when],
  );
type Due = { device_id: number; endpoint: string; story_id: number; update_text: string; resolved: boolean; through: string };
const due = async (now = NOON) =>
  (await as(db, "service_role", null, () => db.query<Due>(`select *, through::text as through from public.push_due($1)`, [now]))).rows;
/** push_sent uses the real clock, so the test sets the moment afterwards. */
const sent = async (d: Due, when = NOON) => {
  await as(db, "service_role", null, () => db.query(`select public.push_sent($1, $2, $3)`, [d.device_id, d.story_id, d.through]));
  await db.query(`update public.push_follows set last_sent_at = $1 where device_id = $2 and story_id = $3`, [when, d.device_id, d.story_id]);
};
const count = async (table: string) => (await db.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0].n;

beforeAll(async () => {
  db = await freshDatabase();
});
beforeEach(async () => {
  await db.exec(`delete from public.push_devices; delete from public.story_updates;`);
});

describe("who may do what", () => {
  it("lets nobody read or write the tables through the API", async () => {
    await save("a", { stories: [await createStory(db)] });
    for (const role of ["anon", "authenticated"] as Role[]) {
      for (const sql of ["select * from public.push_devices", "select * from public.push_follows", "delete from public.push_devices", "update public.push_devices set max_per_day = 9"]) {
        await expect(as(db, role, null, () => db.query(sql))).rejects.toThrow(/permission denied/);
      }
      for (const call of ["push_due()", "push_sent(1, 1, now())", "push_gone(1)", "forget_old_push_devices()"]) {
        await expect(as(db, role, null, () => db.query(`select public.${call}`))).rejects.toThrow(/permission denied/);
      }
    }
  });
  it("changes or removes a device only for whoever holds its secret", async () => {
    const story = await createStory(db);
    await save("a", { stories: [story] });
    await expect(save("a", { secret: "x".repeat(22) })).rejects.toThrow(/not this device/);
    await as(db, "anon", null, () => db.query(`select public.remove_push_device($1, $2)`, [at("a"), "x".repeat(22)]));
    expect([await count("push_devices"), await count("push_follows")]).toEqual([1, 1]);
    await as(db, "anon", null, () => db.query(`select public.remove_push_device($1, $2)`, [at("a"), SECRET]));
    expect([await count("push_devices"), await count("push_follows")]).toEqual([0, 0]);
  });
  it("accepts only the addresses of real push services", async () => {
    for (const endpoint of [
      "https://evil.example/fcm.googleapis.com/x",
      "http://fcm.googleapis.com/fcm/send/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://fcm.googleapis.com@evil.example/x",
      "https://evilpush.apple.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://169.254.169.254/latest",
      "https://fcm.googleapis.com/a b",
    ]) await expect(save("", { endpoint }), endpoint).rejects.toThrow(/check constraint/);
    for (const endpoint of ["https://web.push.apple.com/QOabc", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-by3p.notify.windows.com/w/?token=a%2b"]) await save("", { endpoint });
    expect(await count("push_devices")).toBe(3);
    await expect(save("k", { key: "short" })).rejects.toThrow(/check constraint/);
  });
  it("stops a flood of made-up devices", async () => {
    const flood = (from: number, to: number, age: string, who: string | null = null) =>
      db.query(`insert into public.push_devices (user_id, endpoint, p256dh, auth, created_at) select $6, $1 || n, $2, $3, now() - $7::interval from generate_series($4::int, $5::int) n`, [at("f"), KEY, SECRET, from, to, who, age]);
    const user = await createUser(db);
    await flood(1, 200, "1 minute");
    await expect(save("new")).rejects.toThrow(/too many/);
    await save("f1"); // one that is already known still gets through
    await save("mine", { who: user }); // and so does someone who is signed in
    await flood(201, 15_000, "2 days");
    await db.exec(`update public.push_devices set created_at = now() - interval '2 days'`);
    await expect(save("new")).rejects.toThrow(/too many/);
    await save("mine2", { who: user });
    await flood(15_001, 20_000, "2 days", await createUser(db));
    await expect(save("mine3", { who: user })).rejects.toThrow(/too many/);
    await expect(save("f1", { stories: Array.from({ length: 201 }, (_, i) => i) })).rejects.toThrow(/200/);
  });
  it("keeps the ten latest devices of an account", async () => {
    const [user, other] = [await createUser(db), await createUser(db)];
    await save("other", { who: other });
    for (let i = 0; i < 12; i++) {
      await save(`d${i}`, { who: user });
      await db.query(`update public.push_devices set seen_at = now() - interval '1 day' + $2 * interval '1 minute' where endpoint = $1`, [at(`d${i}`), i]);
    }
    const left = (await db.query<{ endpoint: string }>(`select endpoint from public.push_devices where user_id = $1 order by seen_at`, [user])).rows;
    expect(left.map((r) => r.endpoint)).toEqual(Array.from({ length: 10 }, (_, i) => at(`d${i + 2}`)));
    expect(await count("push_devices")).toBe(11);
  });
  it("ties a device to the account while signed in, and goes with it", async () => {
    const user = await createUser(db);
    await save("a", { who: user });
    await save("a"); // signed out
    await as(db, "authenticated", user, () => db.query(`select public.delete_my_account()`));
    expect(await count("push_devices")).toBe(1);
    const other = await createUser(db);
    await save("a", { who: other });
    await as(db, "authenticated", other, () => db.query(`select public.delete_my_account()`));
    expect(await count("push_devices")).toBe(0);
  });
  it("shows the public key once the pipeline has written it down", async () => {
    const key = () => as(db, "anon", null, async () => (await db.query<{ k: string | null }>(`select public.push_key() as k`)).rows[0].k);
    expect(await key()).toBeNull();
    await db.query(`insert into public.pipeline_state (key, value) values ('push_public_key', 'BPublic')`);
    expect(await key()).toBe("BPublic");
  });
});

describe("the list of stories", () => {
  it("keeps what a story was told about when the list is saved again", async () => {
    const [a, b, closed] = [await createStory(db), await createStory(db), await createStory(db, { status: "closed" })];
    await save("a", { stories: [a, closed, 999_999] });
    await early();
    await save("a", { stories: [a, b] });
    const rows = (await db.query<{ story_id: number; old: boolean }>(`select story_id, news_after < '2027-01-02' and news_after > '2026-12-31' as old from public.push_follows order by story_id`)).rows;
    expect(rows).toEqual([{ story_id: a, old: true }, { story_id: b, old: false }]);
    await save("a", { stories: [b] });
    expect(await count("push_follows")).toBe(1);
  });
  it("falls back to UTC for a time zone that doesn't exist", async () => {
    await save("a", { zone: "Mars/Olympus" });
    await save("b", { zone: "America/Chicago" });
    expect((await db.query(`select time_zone from public.push_devices order by endpoint`)).rows).toEqual([{ time_zone: "UTC" }, { time_zone: "America/Chicago" }]);
  });
});

describe("who is due a notification", () => {
  it("tells followers about approved news once, and nobody else", async () => {
    const [story, other] = [await createStory(db), await createStory(db)];
    await save("a", { stories: [story] });
    await save("b", { stories: [other] });
    await early();
    await news(story, before(30), "The cub was found");
    await news(other, before(30), "Waiting", "pending");
    await news(other, before(30), "Wrong", "rejected");
    const [one, ...rest] = await due();
    expect(rest).toEqual([]);
    expect(one).toMatchObject({ endpoint: at("a"), story_id: story, update_text: "The cub was found", resolved: false });
    await sent(one);
    expect(await due()).toEqual([]);
    expect(await due("2027-03-11T13:00:00Z")).toEqual([]);
  });
  it("leaves out news from before the reader followed", async () => {
    const story = await createStory(db);
    await news(story, before(60));
    await save("a", { stories: [story] });
    await db.query(`update public.push_follows set news_after = $1`, [before(45)]);
    expect(await due()).toEqual([]);
  });
  it("waits 20 minutes, and gives up after 3 days", async () => {
    const story = await createStory(db);
    await save("a", { stories: [story], quiet: [0, 0] });
    await early();
    await news(story, before(10));
    expect(await due()).toEqual([]);
    expect(await due(before(-15))).toHaveLength(1);
    expect(await due("2027-03-13T12:30:00Z")).toEqual([]);
  });
  it("sends one notification for a story in 24 hours and puts the rest in the next", async () => {
    const story = await createStory(db);
    await save("a", { stories: [story] });
    await early();
    await news(story, before(60), "First");
    await sent((await due())[0]);
    await news(story, before(-60), "Second");
    await news(story, before(-120), "Third");
    expect(await due(before(-180))).toEqual([]);
    const next = await due(before(-24 * 60));
    expect(next.map((d) => d.update_text)).toEqual(["Third"]);
  });
  it("puts an ending first and says so", async () => {
    const [moved, ended] = [await createStory(db), await createStory(db)];
    await save("a", { stories: [moved, ended], max: 1 });
    await early();
    await news(moved, before(30));
    await news(ended, before(90), "Home at last");
    await db.query(`update public.stories set status = 'resolved', resolved_at = $1 where id = $2`, [before(80), ended]);
    const rows = await due();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ story_id: ended, resolved: true, update_text: "Home at last" });
    // The day's one is used up; the other story gets its turn a day later.
    await sent(rows[0]);
    expect(await due(before(-60))).toEqual([]);
    expect((await due(before(-24 * 60))).map((d) => d.story_id)).toEqual([moved]);
  });
  it("counts the day's limit for each device on its own", async () => {
    const stories = [await createStory(db), await createStory(db), await createStory(db), await createStory(db)];
    await save("a", { stories });
    await save("b", { stories, max: 2 });
    await early();
    for (const s of stories) await news(s, before(30));
    const rows = await due();
    expect([rows.filter((d) => d.endpoint === at("a")).length, rows.filter((d) => d.endpoint === at("b")).length]).toEqual([3, 2]);
  });
  it("keeps quiet at night on the reader's own clock", async () => {
    const story = await createStory(db);
    await save("lubbock", { stories: [story], zone: "America/Chicago" }); // 6 hours behind in winter
    await save("day", { stories: [story], zone: "America/Chicago", quiet: [9, 17] });
    await save("never", { stories: [story], zone: "America/Chicago", quiet: [8, 8] });
    await early();
    await news(story, "2027-03-09T20:00:00Z");
    const who = async (now: string) => (await due(now)).map((d) => d.endpoint.split("/").pop()).sort();
    expect(await who("2027-03-10T03:59:00Z")).toEqual(["day", "lubbock", "never"]); // 9:59 pm
    expect(await who("2027-03-10T04:00:00Z")).toEqual(["day", "never"]); // 10 pm
    expect(await who("2027-03-10T13:59:00Z")).toEqual(["day", "never"]); // 7:59 am
    expect(await who("2027-03-10T14:00:00Z")).toEqual(["day", "lubbock", "never"]); // 8 am
    expect(await who("2027-03-10T15:00:00Z")).toEqual(["lubbock", "never"]); // 9 am
  });
  it("forgets devices that are gone or unused", async () => {
    await save("a", { stories: [await createStory(db)] });
    await save("b");
    const id = (await db.query<{ id: number }>(`select id from public.push_devices where endpoint = $1`, [at("a")])).rows[0].id;
    await as(db, "service_role", null, () => db.query(`select public.push_gone($1)`, [id]));
    expect([await count("push_devices"), await count("push_follows")]).toEqual([1, 0]);
    await db.query(`update public.push_devices set seen_at = now() - interval '181 days'`);
    const n = await as(db, "service_role", null, () => db.query(`select public.forget_old_push_devices() as n`));
    expect(n.rows).toEqual([{ n: 1 }]);
  });
});
