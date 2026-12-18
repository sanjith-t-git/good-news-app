import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, freshDatabase, type Role } from "./harness";

let db: PGlite;

beforeAll(async () => {
  db = await freshDatabase();
});

describe("pipeline trigger", () => {
  it("is scheduled every 15 minutes", async () => {
    const { rows } = await db.query(`select jobname, schedule, command from cron.job`);
    expect(rows).toEqual([
      {
        jobname: "trigger-pipeline",
        schedule: "7,22,37,52 * * * *",
        command: "select private.trigger_pipeline()",
      },
    ]);
  });

  it("fails clearly without a token, then asks GitHub to start the workflow", async () => {
    await expect(db.query(`select private.trigger_pipeline()`)).rejects.toThrow(
      /github_dispatch_token is missing/,
    );
    await db.exec(`insert into vault.decrypted_secrets values ('github_dispatch_token', 'test')`);
    await db.query(`select private.trigger_pipeline()`);
    const { rows } = await db.query<{
      url: string;
      body: unknown;
      headers: Record<string, string>;
    }>(`select url, body, headers from net.http_request_queue`);
    expect(rows).toHaveLength(1);
    expect(rows[0].url).toMatch(/\/actions\/workflows\/pipeline\.yml\/dispatches$/);
    expect(rows[0].body).toEqual({ ref: "main" });
    expect(rows[0].headers.Authorization).toBe("Bearer test");
  });

  it.each<Role>(["anon", "authenticated", "service_role"])("cannot be called by %s", async (role) => {
    await expect(
      as(db, role, null, () => db.query(`select private.trigger_pipeline()`)),
    ).rejects.toThrow(/permission denied/);
  });
});
