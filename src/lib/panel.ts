import "server-only";
import { and, asc, eq, gte, inArray, isNull, lt, notInArray, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db";
import { bookings, chairTime, clients, stylists, tips, waitlist, type Booking, type Client, type Salon } from "@/db/schema";
import { freeSpans, type Span } from "./availability";
import { sweepHolds } from "./booking";
import { dayKey, loadChairs, loadDays, type Chair } from "./schedule";
import { addDays, toInstant, toLocal, weekday } from "./time";

export type Visit = { booking: Booking; client: Client; start: number; end: number };
export type Block = Span & { id: string; reason: string };
export type Lane = { chair: Chair; hours: Span | null; visits: Visit[]; blocks: Block[]; developing: Span[]; gaps: Span[] };

export const nowIn = (salon: Salon) => toLocal(new Date(), salon.timezone);

export async function dayVisits(salon: Salon, from: string, to: string) {
  const db = await getDb();
  return db
    .select({ booking: bookings, client: clients })
    .from(bookings)
    .innerJoin(clients, eq(clients.id, bookings.clientId))
    .where(and(eq(bookings.salonId, salon.id), notInArray(bookings.status, ["cancelled", "unpaid"]), gte(bookings.startsAt, toInstant(from, 0, salon.timezone)), lt(bookings.startsAt, toInstant(addDays(to, 1), 0, salon.timezone))))
    .orderBy(asc(bookings.startsAt));
}

/** One day, one line per chair, or just one chair for a stylist’s own login. */
export async function dayBoard(salon: Salon, date: string, only?: string | null): Promise<Lane[]> {
  const db = await getDb();
  await sweepHolds(db);
  const chairs = (await loadChairs(db, [salon.id])).filter((c) => !only || c.id === only);
  if (!chairs.length) return [];
  const tz = salon.timezone;
  const [days, rows, blocks] = await Promise.all([
    loadDays(db, chairs, [date], tz),
    dayVisits(salon, date, date),
    db.select().from(chairTime).where(and(inArray(chairTime.stylistId, chairs.map((c) => c.id)), isNull(chairTime.bookingId), isNull(chairTime.waitlistId), lt(chairTime.startsAt, toInstant(addDays(date, 1), 0, tz)), gte(chairTime.endsAt, toInstant(date, 0, tz)))),
  ]);
  return chairs.map((chair) => {
    const day = days.get(dayKey(chair.id, date))!;
    const visits = rows
      .filter((r) => r.booking.stylistId === chair.id)
      .map((r) => {
        const start = toLocal(r.booking.startsAt, tz).min;
        return { ...r, start, end: start + (r.booking.endsAt.getTime() - r.booking.startsAt.getTime()) / 60000 };
      });
    const developing = visits
      .filter((v) => v.booking.status !== "no_show")
      .flatMap((v) => {
        const at = v.booking.parts.map((_, i, all) => v.start + all.slice(0, i).reduce((n, p) => n + p.min, 0));
        return v.booking.parts.map((p, i) => ({ start: at[i], end: at[i] + p.min, dev: p.kind === "dev" })).filter((p) => p.dev);
      });
    const inside = (g: Span) => developing.some((d) => g.start >= d.start && g.end <= d.end);
    return {
      chair,
      hours: day.hours,
      visits,
      blocks: blocks.filter((b) => b.stylistId === chair.id).map((b) => {
        const s = toLocal(b.startsAt, tz);
        const e = toLocal(b.endsAt, tz);
        return { id: b.id, reason: b.reason, start: s.date < date ? 0 : s.min, end: e.date > date ? 1440 : e.min };
      }).filter((b) => b.end > b.start),
      developing,
      gaps: freeSpans(day.hours, day.busy).filter((g) => g.end - g.start >= 15 && !inside(g)),
    };
  });
}

const minutes = (s: Span | null) => (s ? s.end - s.start : 0);

/** How much of a lane's working day needs the stylist's hands. */
export function filled(lane: Lane) {
  const work = lane.visits.filter((v) => v.booking.status !== "no_show").reduce((n, v) => n + v.booking.parts.filter((p) => p.kind === "work").reduce((x, p) => x + p.min, 0), 0);
  const off = lane.blocks.reduce((n, b) => n + Math.max(0, Math.min(b.end, lane.hours?.end ?? 0) - Math.max(b.start, lane.hours?.start ?? 0)), 0);
  const day = Math.max(0, minutes(lane.hours) - off);
  return { work, day, share: day ? Math.min(1, work / day) : 0 };
}

export async function waitingFor(salon: Salon, date: string) {
  const db = await getDb();
  return db.select().from(waitlist).where(and(eq(waitlist.salonId, salon.id), eq(waitlist.day, date), eq(waitlist.status, "waiting")));
}

/** Whether this client has had, or has booked, a visit in this chair. */
export async function satWith(db: Db, clientId: string, stylistId: string) {
  const rows = await db.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.clientId, clientId), eq(bookings.stylistId, stylistId), notInArray(bookings.status, ["cancelled", "unpaid"]))).limit(1);
  return rows.length > 0;
}

export type ClientRow = Client & { visits: number; spent: number; last: Date | null; next: Date | null; missed: number };
export async function clientRows(salon: Salon, only?: string | null): Promise<ClientRow[]> {
  const db = await getDb();
  await sweepHolds(db);
  const rows = await db
    .select({
      client: clients,
      visits: sql<number>`count(*) filter (where ${bookings.status} = 'done')::int`,
      spent: sql<number>`coalesce(sum(${bookings.totalCents}) filter (where ${bookings.status} = 'done'), 0)::int`,
      last: sql<string | null>`max(${bookings.startsAt}) filter (where ${bookings.status} = 'done')`,
      next: sql<string | null>`min(${bookings.startsAt}) filter (where ${bookings.status} in ('pending', 'confirmed', 'arrived'))`,
      missed: sql<number>`count(*) filter (where ${bookings.status} = 'no_show')::int`,
    })
    .from(clients)
    .leftJoin(bookings, eq(bookings.clientId, clients.id))
    .where(and(eq(clients.salonId, salon.id), only ? sql`EXISTS (SELECT 1 FROM bookings mine WHERE mine.client_id = ${clients.id} AND mine.stylist_id = ${only} AND mine.status NOT IN ('cancelled', 'unpaid'))` : undefined))
    .groupBy(clients.id)
    .orderBy(asc(clients.name));
  const day = (d: string | null) => (d ? new Date(d) : null);
  return rows.map(({ client, last, next, ...r }) => ({ ...client, ...r, last: day(last), next: day(next) }));
}

/** New, regular, due or drifting, from how long ago they last sat down. */
export function standing(c: ClientRow, now = new Date()): "New" | "Regular" | "Due a visit" | "Drifting" {
  if (!c.last) return "New";
  const weeks = (now.getTime() - c.last.getTime()) / 6048e5;
  if (c.next || weeks < 7) return c.visits > 1 ? "Regular" : "New";
  return weeks < 14 ? "Due a visit" : "Drifting";
}

/** Monday of the week this date is in. */
export const monday = (date: string) => addDays(date, -((weekday(date) + 6) % 7));

export async function finished(salon: Salon, from: string) {
  const db = await getDb();
  await sweepHolds(db);
  return db
    .select({ booking: bookings, stylist: stylists.name })
    .from(bookings)
    .innerJoin(stylists, eq(stylists.id, bookings.stylistId))
    .where(and(eq(bookings.salonId, salon.id), eq(bookings.status, "done"), gte(bookings.startsAt, toInstant(from, 0, salon.timezone))))
    .orderBy(asc(bookings.startsAt));
}

/** Tips paid by card since a day, by chair. */
export async function tipsSince(salon: Salon, from: string): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db
    .select({ id: tips.stylistId, cents: sql<number>`sum(${tips.cents})::int` })
    .from(tips)
    .innerJoin(stylists, eq(stylists.id, tips.stylistId))
    .where(and(eq(stylists.salonId, salon.id), eq(tips.status, "paid"), gte(tips.updatedAt, toInstant(from, 0, salon.timezone))))
    .groupBy(tips.stylistId);
  return new Map(rows.map((r) => [r.id, r.cents]));
}
