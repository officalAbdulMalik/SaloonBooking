import "server-only";
import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import type { Db, Tx } from "@/db";
import { chairTime, services, stylistHours, stylistServices, stylists, type Salon, type Service, type Stylist } from "@/db/schema";
import { startTimes, type Part, type Span } from "./availability";
import { addDays, toInstant, toLocal, weekday } from "./time";

export type Chair = Stylist & { serviceIds: string[]; hours: Record<number, Span> };
export type Day = { hours: Span | null; busy: Span[] };
/** `${stylistId}|${date}` */
export type Days = Map<string, Day>;
export const dayKey = (stylistId: string, date: string) => `${stylistId}|${date}`;

export async function loadChairs(db: Db | Tx, salonIds: string[]): Promise<Chair[]> {
  if (!salonIds.length) return [];
  const rows = await db
    .select()
    .from(stylists)
    .where(and(inArray(stylists.salonId, salonIds), eq(stylists.active, true)))
    .orderBy(asc(stylists.position), asc(stylists.name));
  const ids = rows.map((r) => r.id);
  if (!ids.length) return [];
  const [hours, does] = await Promise.all([
    db.select().from(stylistHours).where(inArray(stylistHours.stylistId, ids)),
    db.select().from(stylistServices).where(inArray(stylistServices.stylistId, ids)),
  ]);
  return rows.map((r) => ({
    ...r,
    serviceIds: does.filter((d) => d.stylistId === r.id).map((d) => d.serviceId),
    hours: Object.fromEntries(hours.filter((h) => h.stylistId === r.id).map((h) => [h.weekday, { start: h.startMin, end: h.endMin }])),
  }));
}

export async function loadServices(db: Db | Tx, salonIds: string[]): Promise<Service[]> {
  if (!salonIds.length) return [];
  return db
    .select()
    .from(services)
    .where(and(inArray(services.salonId, salonIds), eq(services.active, true)))
    .orderBy(asc(services.position), asc(services.name));
}

/** Working hours and busy stretches for these chairs on these dates, in the salon's wall-clock minutes. */
export async function loadDays(db: Db | Tx, chairs: Chair[], dates: string[], tz: string, ignoreBookingId?: string): Promise<Days> {
  const days: Days = new Map();
  for (const c of chairs) for (const d of dates) days.set(dayKey(c.id, d), { hours: c.hours[weekday(d)] ?? null, busy: [] });
  if (!chairs.length || !dates.length) return days;
  const sorted = [...dates].sort();
  const rows = await db
    .select()
    .from(chairTime)
    .where(
      and(
        inArray(chairTime.stylistId, chairs.map((c) => c.id)),
        lt(chairTime.startsAt, toInstant(addDays(sorted.at(-1)!, 1), 0, tz)),
        gt(chairTime.endsAt, toInstant(sorted[0], 0, tz)),
      ),
    );
  for (const r of rows) {
    if (ignoreBookingId && r.bookingId === ignoreBookingId) continue;
    const a = toLocal(r.startsAt, tz);
    const b = toLocal(r.endsAt, tz);
    // Blocked time can run over several days, so give each day its share.
    for (let d = a.date; d <= b.date; d = addDays(d, 1)) {
      const start = d === a.date ? a.min : 0;
      const end = d === b.date ? b.min : 1440;
      if (end > start) days.get(dayKey(r.stylistId, d))?.busy.push({ start, end });
    }
  }
  return days;
}

type Rules = Pick<Salon, "timezone" | "minNoticeMin" | "maxAheadDays" | "openDeveloping">;

/** The earliest minute on this date a customer may book, or null when the date is out of reach. */
export function earliest(salon: Rules, date: string, now = new Date()): number | null {
  const from = toLocal(new Date(now.getTime() + salon.minNoticeMin * 60000), salon.timezone);
  const today = toLocal(now, salon.timezone).date;
  if (date < from.date || date > addDays(today, salon.maxAheadDays)) return null;
  return date === from.date ? from.min : 0;
}

export function startsFor(salon: Rules, day: Day | undefined, parts: Part[], date: string, now = new Date()): number[] {
  const notBefore = earliest(salon, date, now);
  if (!day || notBefore === null) return [];
  return startTimes(day.hours, day.busy, parts, salon.openDeveloping, notBefore);
}

export const canDo = (chair: Chair, serviceIds: string[]) => serviceIds.every((s) => chair.serviceIds.includes(s));
