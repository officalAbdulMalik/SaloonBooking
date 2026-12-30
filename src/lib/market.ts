import "server-only";
import { and, asc, avg, count, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reviews, salons, services, type Salon, type Service } from "@/db/schema";
import { openPieces, partsOf, totalMin, union, type Span } from "./availability";
import { sweepHolds } from "./booking";
import { canDo, dayKey, earliest, loadChairs, loadDays, startsFor, type Chair } from "./schedule";
import { addDays, today, toLocal } from "./time";

export const DEFAULT_SERVICE = "Cut and finish";
/** Until salons in more than one time zone sign up, "today" on search pages follows this one. */
export const HOME_TZ = "America/New_York";

export async function ratings(): Promise<Map<string, { score: number; count: number }>> {
  const db = await getDb();
  const rows = await db.select({ id: reviews.salonId, score: avg(reviews.rating), n: count() }).from(reviews).where(ne(reviews.status, "removed")).groupBy(reviews.salonId);
  return new Map(rows.map((r) => [r.id, { score: Number(r.score), count: r.n }]));
}

const listedNow = and(eq(salons.status, "live"), eq(salons.listed, true));

export async function serviceNames(): Promise<string[]> {
  const db = await getDb();
  const rows = await db
    .select({ name: services.name, n: sql<number>`count(distinct ${services.salonId})::int` })
    .from(services)
    .innerJoin(salons, eq(salons.id, services.salonId))
    .where(and(listedNow, eq(services.active, true)))
    .groupBy(services.name)
    .orderBy(sql`2 desc`, asc(services.name));
  return rows.map((r) => r.name);
}

export async function areas(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.selectDistinct({ area: salons.area }).from(salons).where(listedNow).orderBy(asc(salons.area));
  return rows.map((r) => r.area);
}

export type Found = {
  id: string;
  slug: string;
  name: string;
  area: string;
  photo: string | null;
  rating: number | null;
  fromCents: number;
  serviceId: string;
  minutes: number;
  /** Every start that would work, so the browser can react to the window without asking again. */
  starts: number[];
};

export async function findSalons({ service, date, area }: { service: string; date: string; area?: string }): Promise<Found[]> {
  const db = await getDb();
  await sweepHolds(db);
  const rows = await db
    .select({ salon: salons, service: services })
    .from(services)
    .innerJoin(salons, eq(salons.id, services.salonId))
    .where(and(listedNow, eq(services.active, true), eq(services.name, service), area ? eq(salons.area, area) : undefined))
    .orderBy(asc(salons.createdAt), asc(salons.name));
  const [chairs, stars] = await Promise.all([loadChairs(db, rows.map((r) => r.salon.id)), ratings()]);
  const byZone = Map.groupBy(rows, (r) => r.salon.timezone);
  const out: Found[] = [];
  for (const [tz, group] of byZone) {
    const mine = chairs.filter((c) => group.some((g) => g.salon.id === c.salonId));
    const days = await loadDays(db, mine, [date], tz);
    for (const { salon, service: s } of group) {
      const parts = partsOf([s]);
      const starts = new Set(mine.filter((c) => c.salonId === salon.id && canDo(c, [s.id])).flatMap((c) => startsFor(salon, days.get(dayKey(c.id, date)), parts, date)));
      out.push({
        id: salon.id,
        slug: salon.slug,
        name: salon.name,
        area: salon.area,
        photo: salon.photo,
        rating: stars.get(salon.id)?.score ?? null,
        fromCents: s.priceCents,
        serviceId: s.id,
        minutes: totalMin(parts),
        starts: [...starts].sort((a, b) => a - b),
      });
    }
  }
  return out;
}

/** The first of the next ten days on which somebody has room. */
export async function nextDayWithRoom(service = DEFAULT_SERVICE): Promise<{ date: string; found: Found[] }> {
  const first = today(HOME_TZ);
  for (let i = 0; i < 10; i++) {
    const date = addDays(first, i);
    const found = await findSalons({ service, date });
    if (found.some((f) => f.starts.length)) return { date, found };
  }
  return { date: first, found: await findSalons({ service, date: first }) };
}

export async function getSalon(slug: string): Promise<Salon | undefined> {
  const db = await getDb();
  return db.query.salons.findFirst({ where: and(eq(salons.slug, slug), eq(salons.status, "live")) });
}

/** The next few days a salon is staffed. */
export function workingDays(salon: Salon, chairs: Chair[], n: number, from = today(salon.timezone)): string[] {
  const out: string[] = [];
  for (let d = from, i = 0; i <= salon.maxAheadDays && out.length < n; d = addDays(d, 1), i++) {
    const w = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (chairs.some((c) => c.hours[w])) out.push(d);
  }
  return out;
}

/** Open pieces for each day, for a visit that needs at least the shortest service on the menu. */
export async function openWeek(salon: Salon, chairs: Chair[], menu: Service[], dates: string[]): Promise<{ date: string; pieces: Span[] }[]> {
  const db = await getDb();
  const days = await loadDays(db, chairs, dates, salon.timezone);
  const shortest = [...menu].sort((a, b) => totalMin(partsOf([a])) - totalMin(partsOf([b])));
  return dates.map((date) => ({
    date,
    pieces: union(
      chairs.flatMap((c) => {
        const s = shortest.find((x) => c.serviceIds.includes(x.id));
        if (!s) return [];
        const parts = partsOf([s]);
        return openPieces(startsFor(salon, days.get(dayKey(c.id, date)), parts, date), totalMin(parts));
      }),
    ),
  }));
}

/** Everything the browser needs to work out start times by itself, for whichever services are ticked. */
export type OpenDay = { date: string; notBefore: number | null; chairs: { id: string; hours: Span | null; busy: Span[] }[] };

export async function openDays(salon: Salon, chairs: Chair[], dates: string[], { ignore, desk = false }: { ignore?: string; desk?: boolean } = {}): Promise<OpenDay[]> {
  const db = await getDb();
  await sweepHolds(db);
  const days = await loadDays(db, chairs, dates, salon.timezone, ignore);
  // The desk can book right up to the minute. Customers follow the salon’s notice and look-ahead rules.
  const now = toLocal(new Date(), salon.timezone);
  const deskFrom = (d: string) => (d < now.date ? null : d === now.date ? now.min : 0);
  return dates.map((date) => ({ date, notBefore: desk ? deskFrom(date) : earliest(salon, date), chairs: chairs.map((c) => ({ id: c.id, ...days.get(dayKey(c.id, date))! })) }));
}
