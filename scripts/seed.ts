import { sql } from "drizzle-orm";
import { connect, migrate } from "@/db";
import { seed } from "@/db/seed";

/** Puts the sample salons into the database at DATABASE_URL. Refuses if it already holds any. */
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL first. The local database fills itself with sample data.");
  const raw = await connect({ url });
  await migrate(raw);
  const { rows } = await raw.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM salons`);
  if (rows[0].n) throw new Error("This database already has salons in it, so nothing was added.");
  console.log(await seed(raw.db));
  await raw.close();
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
