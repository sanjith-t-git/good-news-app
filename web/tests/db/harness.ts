import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

const repoRoot = join(import.meta.dirname, "..", "..", "..");
const migrationsDir = join(repoRoot, "supabase", "migrations");

export function migrationFiles(): string[] {
  return readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => join(migrationsDir, f));
}

/** A fresh in-memory database with the Supabase shim and every migration applied. */
export async function freshDatabase(): Promise<PGlite> {
  const db = new PGlite({ extensions: { vector } });
  await db.exec(readFileSync(join(import.meta.dirname, "supabase-shim.sql"), "utf8"));
  for (const file of migrationFiles()) {
    // pg_cron and pg_net do not exist in PGlite; the shim has stand-ins for what is used.
    const sql = readFileSync(file, "utf8").replace(
      /^create extension if not exists pg_(cron|net)\b.*;$/gm,
      "",
    );
    await db.exec(sql);
  }
  return db;
}

export type Role = "anon" | "authenticated" | "service_role";

/**
 * Run fn as an API role, the way PostgREST does: switch role and set the JWT
 * subject for the transaction, then switch back even if fn throws.
 */
export async function as<T>(
  db: PGlite,
  role: Role,
  userId: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  await db.exec(`set role ${role}`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ""]);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  }
}

/** Create an auth user (anonymous by default), as Supabase Auth would. */
export async function createUser(db: PGlite, opts: { anonymous?: boolean } = {}): Promise<string> {
  const id = randomUUID();
  await db.query(`insert into auth.users (id, is_anonymous) values ($1, $2)`, [
    id,
    opts.anonymous ?? true,
  ]);
  return id;
}

export async function createStory(
  db: PGlite,
  fields: { title?: string; country?: string; status?: string } = {},
): Promise<number> {
  const res = await db.query<{ id: number }>(
    `insert into public.stories (title, country, status, resolved_at)
     values ($1, $2, $3::story_status, case when $3 = 'resolved' then now() end)
     returning id`,
    [fields.title ?? "A story", fields.country ?? "KE", fields.status ?? "developing"],
  );
  return res.rows[0].id;
}
