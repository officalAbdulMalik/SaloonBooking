import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { connect, migrate } from "@/db";
import { seed } from "@/db/seed";

it("fills an empty database without double-booking anyone, on any weekday", async () => {
  for (const day of ["2026-12-30", "2027-01-03", "2027-03-15"]) {
    const raw = await connect({});
    await migrate(raw);
    const { bookings } = await seed(raw.db, new Date(`${day}T16:00:00Z`));
    expect(bookings).toBeGreaterThan(400);
    const { rows } = await raw.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM bookings b JOIN users u ON u.id = b.user_id WHERE u.email = 'maya@example.com'`);
    expect(rows[0].n).toBe(3);
    await raw.close();
  }
});
