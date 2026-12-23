import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { daysBetween } from "@/lib/count";
import type { Numbers } from "@/lib/numbers";
import { as, createStory, createUser, freshDatabase, type Role } from "./harness";

let db: PGlite;
let admin: string;
let reader: string;
let today: string;
beforeAll(async () => {
  db = await freshDatabase();
  admin = await createUser(db, { anonymous: false });
  reader = await createUser(db, { anonymous: false });
  await db.query(`update public.profiles set is_admin = true where user_id = $1`, [admin]);
  today = (await db.query<{ d: string }>(`select public.site_day()::text as d`)).rows[0].d;
}, 60_000);
beforeEach(() => db.exec(`delete from public.visit_days; delete from public.visit_sources; delete from public.use_days; delete from public.follow_days; delete from public.follows; delete from public.stories;`));

const call = (sql: string, args: unknown[] = [], role: Role = "anon", who: string | null = null) => as(db, role, who, () => db.query(sql, args));
const visit = (age: number | null, gap: number | null, source: string | null = null) => call(`select public.count_visit($1, $2, $3)`, [age, gap, source]);
const rows = async (sql: string) => (await db.query(sql)).rows;
const numbers = async () =>
  ((await call(`select public.site_numbers() as n`, [], "authenticated", admin)).rows[0] as { n: Numbers }).n;
const follows = (on: (number | null)[] | null, off: (number | null)[] | null) => call(`select public.count_follows($1, $2)`, [on, off]);
const others = async (story: number, counted = false, who: string | null = null) =>
  ((await call(`select public.other_followers($1, $2) as n`, [story, counted], who ? "authenticated" : "anon", who)).rows[0] as { n: number | null }).n;

/** People who come on the given days (0 is today, 3 is three days ago), each counted as their browser would. */
async function come(...people: number[][]) {
  for (const days of people) {
    const sorted = [...days].sort((a, b) => b - a);
    for (const [i, ago] of sorted.entries()) {
      await db.query(
        `insert into public.visit_days as d (day, age, gap, visits) values ($1::date - $2::integer, $3, $4, 1)
         on conflict (day, age, gap) do update set visits = d.visits + 1`,
        [today, ago, sorted[0] - ago, i ? sorted[i - 1] - ago : 0],
      );
    }
  }
}

describe("counting visits", () => {
  it("lets nobody read or change the counters, except through the functions", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      for (const table of ["visit_days", "visit_sources", "use_days"]) {
        await expect(call(`select * from public.${table}`, [], role, admin)).rejects.toThrow(/permission denied/);
        await expect(call(`delete from public.${table}`, [], role, admin)).rejects.toThrow(/permission denied/);
      }
      await expect(call(`update public.stories set device_follower_count = 99`, [], role, admin)).rejects.toThrow(/permission denied/);
    }
  });

  it("adds up equal visits and keeps nothing else about them", async () => {
    await visit(0, 0, "Reddit");
    await visit(0, 0, null);
    await visit(3, 1, "ignored.com");
    await visit(3, 1);
    expect(await rows(`select day::text, age, gap, visits from public.visit_days order by age`)).toEqual([
      { day: today, age: 0, gap: 0, visits: 2 },
      { day: today, age: 3, gap: 1, visits: 2 },
    ]);
    expect(await rows(`select source, visits from public.visit_sources order by source`)).toEqual([
      { source: "direct", visits: 1 },
      { source: "reddit", visits: 1 },
    ]);
  });

  it("puts nonsense right instead of failing", async () => {
    for (const [age, gap] of [[-5, 9], [null, null], [2, 9], [99999, 0]] as const) await visit(age, gap, "<b>x</b>");
    expect(await rows(`select age, gap, visits from public.visit_days order by age`)).toEqual([
      { age: 0, gap: 0, visits: 2 },
      { age: 2, gap: 2, visits: 1 },
      { age: 400, gap: 1, visits: 1 },
    ]);
    expect(await rows(`select source, visits from public.visit_sources`)).toEqual([{ source: "other", visits: 2 }]);
  });

  it("can't be filled with made-up rows", async () => {
    await db.exec(`insert into public.visit_days select public.site_day(), 1 + n / 100, 1, 1 from generate_series(0, 399, 100) n;
      insert into public.visit_days select public.site_day(), a, g, 1 from generate_series(100, 400) a, generate_series(2, 11) g limit 2996;
      insert into public.visit_sources select public.site_day(), 's' || n, 1 from generate_series(1, 40) n;`);
    await visit(50, 7);
    await visit(1, 1);
    await visit(0, 0, "one-more.com");
    expect(await rows(`select count(*)::integer as n from public.visit_days where age = 50`)).toEqual([{ n: 0 }]);
    expect(await rows(`select visits from public.visit_days where age = 1`)).toEqual([{ visits: 2 }]);
    expect(await rows(`select visits from public.visit_sources where source = 'one-more.com'`)).toEqual([]);
  });

  it("counts only the parts of the site it knows", async () => {
    await call(`select public.count_use('jar')`);
    await call(`select public.count_use('jar')`);
    for (const what of ["'follows'", "null", "'x'"]) await expect(call(`select public.count_use(${what})`)).rejects.toThrow();
    expect(await rows(`select what, uses from public.use_days`)).toEqual([{ what: "jar", uses: 2 }]);
  });
});

describe("the numbers page", () => {
  it("opens for admins only", async () => {
    await expect(call(`select public.site_numbers()`, [], "authenticated", reader)).rejects.toThrow(/only for the people/);
    await expect(call(`select public.site_numbers()`)).rejects.toThrow(/permission denied/);
    await expect(call(`update public.profiles set is_admin = true`, [], "authenticated", reader)).rejects.toThrow(/permission denied/);
  });

  it("answers with zeros before the first visit", async () => {
    const n = await numbers();
    expect(n).toMatchObject({ week: 0, week_before: 0, month: 0, ever: 0, sources: [], stories: [], uses: {}, accounts: 2 });
    expect(n.days).toHaveLength(30);
    expect(n.days.at(-1)).toEqual({ day: today, all: 0, new: 0 });
    expect(daysBetween(n.days[0].day, today)).toBe(29);
  });

  it("counts each person once in a week and a month, however often they came", async () => {
    // Compared with counting the people themselves, which only a test can do.
    let seed = 7;
    const random = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const people = Array.from({ length: 60 }, () => [...new Set(Array.from({ length: 1 + random(6) }, () => random(40)))]);
    await come(...people);
    const between = (from: number, to: number) => people.filter((days) => days.some((d) => d >= from && d <= to)).length;
    const first = (days: number[]) => Math.max(...days);
    const back = (from: number, to: number) => {
      const old = people.filter((days) => first(days) > to);
      return { of: old.length, came: old.filter((days) => days.some((d) => first(days) - d >= from && first(days) - d <= to)).length };
    };
    const n = await numbers();
    expect(n).toMatchObject({ week: between(0, 6), week_before: between(7, 13), month: between(0, 29), ever: 60 });
    expect(n.returned).toEqual({ next_day: back(1, 1), first_week: back(1, 7), second_week: back(8, 14) });
    n.days.forEach((d, i) => {
      expect(d.all).toBe(between(29 - i, 29 - i));
      expect(d.new).toBe(people.filter((days) => first(days) === 29 - i).length);
    });
  });
});

describe("followers", () => {
  it("adds those without an account to those with one", async () => {
    const [a, b] = [await createStory(db), await createStory(db)];
    await db.query(`insert into public.follows (user_id, story_id) values ($1, $2)`, [reader, a]);
    await follows([a, b], []);
    await follows([a], []);
    await follows([], [b]);
    expect((await numbers()).stories).toMatchObject([{ id: a, followers: 3, accounts: 1 }]);
    // The one who asks is never among the others.
    expect(await others(a)).toBe(3);
    expect(await others(a, true)).toBe(2);
    expect(await others(a, false, reader)).toBe(2);
    expect(await others(b, true)).toBe(0);
    expect(await others(999_999)).toBeNull();
  });

  it("never goes below zero, and takes no endless lists", async () => {
    const a = await createStory(db);
    await follows([], [a]);
    expect(await others(a)).toBe(0);
    await expect(follows(null, [a])).rejects.toThrow(/400/);
    await expect(follows(Array.from({ length: 401 }, (_, i) => i), [])).rejects.toThrow(/400/);
    await follows([a, a], [a]); // on and off at once says nothing
    expect(await others(a)).toBe(0);
  });

  it("moves one story's count only so far in a day", async () => {
    const [a, b] = [await createStory(db), await createStory(db)];
    for (let i = 0; i < 105; i++) await follows([a], []);
    expect(await others(a)).toBe(100);
    await follows([a, b], []); // another story still counts
    expect([await others(a), await others(b)]).toEqual([100, 1]);
    for (let i = 0; i < 15; i++) await follows([], [a]);
    expect(await others(a)).toBe(90);
    // The next day, and for a story that many follow already.
    await db.exec(`update public.follow_days set day = day - 1; update public.stories set device_follower_count = 1000 where id = ${a}`);
    await follows([a], []);
    expect(await rows(`select day = public.site_day() as now, most_ups, most_downs from public.follow_days where story_id = ${a} order by day`)).toEqual([
      { now: false, most_ups: 100, most_downs: 10 },
      { now: true, most_ups: 500, most_downs: 250 },
    ]);
    await db.exec(`update public.follow_days set day = day - 2`);
    await follows([b], []);
    expect(await rows(`select story_id from public.follow_days`)).toEqual([{ story_id: b }]);
  });

  it("keeps a story's count when a list has empty places in it", async () => {
    const a = await createStory(db);
    await follows([a], []);
    await follows([a], [null]);
    await follows([null], []);
    expect(await others(a)).toBe(2);
    await follows([null], [a]);
    expect(await others(a)).toBe(1);
  });
});
