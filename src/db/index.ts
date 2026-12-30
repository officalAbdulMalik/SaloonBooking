import { readdir, readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import * as schema from "./schema";
import { isDemo } from "@/lib/env";

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

type Raw = { db: Db; exec: (text: string) => Promise<unknown>; close: () => Promise<void> };

/** Real Postgres when there is a DATABASE_URL, otherwise a Postgres that lives in a folder (or in memory for tests). */
export async function connect(target: { url?: string; dir?: string }): Promise<Raw> {
  if (target.url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const pool = new Pool({ connectionString: target.url, max: 10 });
    return { db: drizzle(pool, { schema }), exec: (t) => pool.query(t), close: () => pool.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { btree_gist } = await import("@electric-sql/pglite/contrib/btree_gist");
  const { drizzle } = await import("drizzle-orm/pglite");
  if (target.dir) await mkdir(path.dirname(target.dir), { recursive: true });
  const client = await PGlite.create({ dataDir: target.dir, extensions: { btree_gist } });
  return {
    db: drizzle(client, { schema }) as unknown as Db,
    exec: (t) => client.exec(t),
    close: () => client.close(),
  };
}

export async function migrate(raw: Raw) {
  await raw.exec("CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, run_at timestamptz NOT NULL DEFAULT now())");
  const dir = path.join(process.cwd(), "db/migrations");
  const done = await raw.db.execute<{ name: string }>(sql`SELECT name FROM _migrations`);
  const seen = new Set(done.rows.map((r) => r.name));
  const ran: string[] = [];
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (seen.has(file)) continue;
    const body = await readFile(path.join(dir, file), "utf8");
    await raw.exec(`BEGIN;\n${body}\nINSERT INTO _migrations (name) VALUES ('${file}');\nCOMMIT;`);
    ran.push(file);
  }
  return ran;
}

export const localDir = () => process.env.LOCAL_DB_DIR ?? path.join(process.cwd(), ".data/db");

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) return (await connect({ url })).db;
  if (!isDemo()) throw new Error("DATABASE_URL is not set. A production site needs a Postgres database.");
  const raw = await connect({ dir: localDir() });
  await migrate(raw);
  const { rows } = await raw.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM salons`);
  if (rows[0].n === 0) {
    const { seed } = await import("./seed");
    await seed(raw.db);
  }
  return raw.db;
}

const store = globalThis as unknown as { __db?: Promise<Db> };

export function getDb(): Promise<Db> {
  store.__db ??= open().catch((e) => {
    store.__db = undefined;
    throw e;
  });
  return store.__db;
}
