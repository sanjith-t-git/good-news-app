import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createStory, createUser, freshDatabase } from "./harness";

let db: PGlite;

/** A 384-dimension unit vector pointing mostly along `axis`, as pgvector text. */
const vec = (axis: number, tilt = 0): string => {
  const v = new Array(384).fill(0);
  v[axis] = 1;
  v[(axis + 1) % 384] = tilt;
  const norm = Math.hypot(...v);
  return `[${v.map((x) => x / norm).join(",")}]`;
};

beforeAll(async () => {
  db = await freshDatabase();
  const rescue = await createStory(db, {
    title: "Dog rescued from well",
    country: "GB",
  });
  const clinic = await createStory(db, {
    title: "Clinic opens",
    country: "KE",
  });
  const resolved = await createStory(db, {
    title: "Old story",
    country: "GB",
    status: "resolved",
  });
  for (const [id, v] of [
    [rescue, vec(0)],
    [clinic, vec(10)],
    [resolved, vec(0, 0.01)],
  ] as const) {
    await db.query(
      `insert into public.story_centroids (story_id, centroid) values ($1, $2::extensions.halfvec)`,
      [id, v],
    );
  }
  await db.query(
    `insert into public.articles (url, outlet, title, places, organizations, story_id)
     values ('https://a.example/1', 'a.example', 'Dog rescued', '{Leeds}', '{RSPCA}', $1),
            ('https://b.example/2', 'b.example', 'Dog saved', '{Leeds,Otley}', '{}', $1)`,
    [rescue],
  );
});

afterAll(async () => {
  await db.close();
});

const match = (v: string, k = 5) =>
  db.query<{
    story_id: number;
    similarity: number;
    country: string;
    places: string[];
    organizations: string[];
  }>(`select * from public.match_active_stories($1::extensions.halfvec, $2)`, [
    v,
    k,
  ]);

describe("match_active_stories", () => {
  it("returns active stories nearest first, with what the merge guard needs", async () => {
    const res = await as(db, "service_role", null, () => match(vec(0, 0.1)));
    expect(res.rows.map((r) => r.country)).toEqual(["GB", "KE"]); // the resolved story is left out
    expect(res.rows[0].similarity).toBeGreaterThan(0.99);
    expect(res.rows[0].places.sort()).toEqual(["Leeds", "Otley"]);
    expect(res.rows[0].organizations).toEqual(["RSPCA"]);
    expect(res.rows[1].places).toEqual([]);
  });

  it("caps how many stories it returns", async () => {
    const res = await as(db, "service_role", null, () => match(vec(0), 1));
    expect(res.rows).toHaveLength(1);
  });

  it("is not callable by visitors or signed-in users", async () => {
    const user = await createUser(db);
    await expect(as(db, "anon", null, () => match(vec(0)))).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      as(db, "authenticated", user, () => match(vec(0))),
    ).rejects.toThrow(/permission denied/);
  });
});
