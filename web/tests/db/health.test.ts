import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, freshDatabase } from "./harness";

let db: PGlite;

beforeAll(async () => {
  db = await freshDatabase();
});

const health = () =>
  as(db, "anon", null, () =>
    db.query<{ h: { status: string } }>(`select public.pipeline_health() as h`),
  );

const processedAgo = (age: string) =>
  db.query(
    `insert into public.pipeline_state (key, value, updated_at)
     values ('last_gdelt_file', '20261218184500', now() - $1::interval)
     on conflict (key) do update set updated_at = excluded.updated_at`,
    [age],
  );

describe("pipeline health check", () => {
  it("fails with HTTP 503 when no file was ever processed", async () => {
    await expect(health()).rejects.toMatchObject({ code: "PT503" });
  });

  it("is ok for visitors while files are being processed", async () => {
    await processedAgo("110 minutes");
    expect((await health()).rows[0].h.status).toBe("ok");
  });

  it("fails with HTTP 503 after 2 hours without a file", async () => {
    await processedAgo("121 minutes");
    await expect(health()).rejects.toMatchObject({ code: "PT503" });
  });
});
