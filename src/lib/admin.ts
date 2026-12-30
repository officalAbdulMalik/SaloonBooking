import "server-only";
import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, contactMessages, payments, platformSettings, reviews, salons, services, stylistHours, stylists, tips, users } from "@/db/schema";
import { sweepHolds } from "./booking";
import { HOME_TZ } from "./market";
import { addDays, dayMonth, toInstant, toLocal, today, weekday } from "./time";

export const settings = async () => (await (await getDb()).select().from(platformSettings))[0];

export async function todo() {
  const db = await getDb();
  const [[a], [b], [c]] = await Promise.all([
    db.select({ n: count() }).from(salons).where(eq(salons.status, "waiting")),
    db.select({ n: count() }).from(reviews).where(eq(reviews.status, "reported")),
    db.select({ n: count() }).from(contactMessages).where(eq(contactMessages.answered, false)),
  ]);
  return { salons: a.n, reviews: b.n, messages: c.n };
}

/** The last 14 whole days, plus how full each area’s chairs were. */
export async function fortnight() {
  const db = await getDb();
  await sweepHolds(db);
  const end = today(HOME_TZ);
  const dates = Array.from({ length: 14 }, (_, i) => addDays(end, i - 14));
  const rows = await db
    .select({ salonId: bookings.salonId, at: bookings.startsAt, status: bookings.status, cents: bookings.totalCents, parts: bookings.parts })
    .from(bookings)
    .where(and(gte(bookings.startsAt, toInstant(dates[0], 0, HOME_TZ)), lt(bookings.startsAt, toInstant(end, 0, HOME_TZ)), inArray(bookings.status, ["done", "no_show", "arrived", "confirmed"])));
  const live = await db.select().from(salons).where(eq(salons.status, "live"));
  const hours = await db.select({ salonId: stylists.salonId, w: stylistHours.weekday, a: stylistHours.startMin, b: stylistHours.endMin }).from(stylistHours).innerJoin(stylists, and(eq(stylists.id, stylistHours.stylistId), eq(stylists.active, true)));
  const times = (w: number) => dates.filter((d) => weekday(d) === w).length;
  const areas = [...Map.groupBy(live, (s) => s.area)].map(([area, list]) => {
    const ids = new Set(list.map((s) => s.id));
    const room = hours.filter((h) => ids.has(h.salonId)).reduce((n, h) => n + (h.b - h.a) * times(h.w), 0);
    const mine = rows.filter((r) => ids.has(r.salonId) && r.status !== "no_show");
    const used = mine.reduce((n, r) => n + r.parts.reduce((x, p) => x + (p.kind === "work" ? p.min : 0), 0), 0);
    return { id: area, area, salons: list.length, visits: mine.length, share: room ? Math.min(1, used / room) : 0 };
  }).sort((a, b) => b.share - a.share);
  const real = rows.filter((r) => r.status !== "no_show");
  return {
    days: dates.map((d) => { const n = real.filter((r) => toLocal(r.at, HOME_TZ).date === d).length; return { key: d, label: dayMonth(d), value: n, text: String(n) }; }),
    visits: real.length,
    cents: real.reduce((n, r) => n + r.cents, 0),
    missed: rows.length ? (rows.length - real.length) / rows.length : 0,
    live: live.length,
    areas,
  };
}

export async function salonRows() {
  const db = await getDb();
  const [list, chairs, menu, owners] = await Promise.all([
    db.select().from(salons).orderBy(sql`case ${salons.status} when 'waiting' then 0 when 'live' then 1 else 2 end`, salons.name),
    db.select({ id: stylists.salonId, n: sql<number>`count(distinct ${stylists.id})::int`, open: sql<number>`count(distinct ${stylistHours.stylistId})::int` }).from(stylists).leftJoin(stylistHours, eq(stylistHours.stylistId, stylists.id)).where(eq(stylists.active, true)).groupBy(stylists.salonId),
    db.select({ id: services.salonId, n: count() }).from(services).where(eq(services.active, true)).groupBy(services.salonId),
    db.execute<{ salon_id: string; name: string; email: string }>(sql`select m.salon_id, u.name, u.email from memberships m join users u on u.id = m.user_id where m.role = 'owner'`),
  ]);
  return list.map((s) => ({ ...s, chairs: chairs.find((c) => c.id === s.id)?.n ?? 0, staffed: chairs.find((c) => c.id === s.id)?.open ?? 0, menu: menu.find((m) => m.id === s.id)?.n ?? 0, owner: owners.rows.find((o) => o.salon_id === s.id) }));
}

/** Finished visits in one month, by salon, with the platform’s share worked out at today’s rate. */
export async function monthRows(month: string) {
  const db = await getDb();
  await sweepHolds(db);
  const next = addDays(`${month}-28`, 5).slice(0, 7);
  const [rows, { feePct }] = await Promise.all([
    db
      .select({ id: salons.id, name: salons.name, area: salons.area, photo: salons.photo, visits: count(), cents: sql<number>`sum(${bookings.totalCents})::int` })
      .from(bookings)
      .innerJoin(salons, eq(salons.id, bookings.salonId))
      .where(and(eq(bookings.status, "done"), gte(bookings.startsAt, toInstant(`${month}-01`, 0, HOME_TZ)), lt(bookings.startsAt, toInstant(`${next}-01`, 0, HOME_TZ))))
      .groupBy(salons.id)
      .orderBy(sql`6 desc`),
    settings(),
  ]);
  return { fee: Number(feePct), rows: rows.map((r) => ({ ...r, due: Math.round((r.cents * Number(feePct)) / 100) })) };
}

export async function customerRows() {
  const db = await getDb();
  const rows = await db
    .select({
      user: users,
      n: sql<number>`count(*) filter (where ${bookings.id} is not null and ${bookings.status} not in ('cancelled', 'unpaid'))::int`,
      late: sql<number>`count(*) filter (where ${bookings.lateCancel})::int`,
      missed: sql<number>`count(*) filter (where ${bookings.status} = 'no_show')::int`,
      last: sql<string | null>`max(${bookings.startsAt}) filter (where ${bookings.status} = 'done')`,
    })
    .from(users)
    .leftJoin(bookings, eq(bookings.userId, users.id))
    .where(eq(users.role, "customer"))
    .groupBy(users.id)
    .orderBy(users.name, users.email);
  return rows.map(({ user, last, ...r }) => ({ ...user, ...r, last: last ? new Date(last) : null }));
}

export async function depositRows(month: string) {
  const db = await getDb();
  const next = addDays(`${month}-28`, 5).slice(0, 7);
  const within = (at: typeof payments.createdAt | typeof tips.createdAt) => and(gte(at, toInstant(`${month}-01`, 0, HOME_TZ)), lt(at, toInstant(`${next}-01`, 0, HOME_TZ)));
  const thanks = await db
    .select({ id: tips.id, ref: bookings.ref, salon: salons.name, cents: tips.cents, status: tips.status, createdAt: tips.createdAt })
    .from(tips)
    .innerJoin(bookings, eq(bookings.id, tips.bookingId))
    .innerJoin(salons, eq(salons.id, bookings.salonId))
    .where(within(tips.createdAt))
    .orderBy(sql`${tips.createdAt} desc`)
    .limit(200);
  const paid = await db
    .select({ id: payments.id, ref: bookings.ref, salon: salons.name, cents: payments.cents, back: payments.refundCents, status: payments.status, createdAt: payments.createdAt })
    .from(payments)
    .innerJoin(bookings, eq(bookings.id, payments.bookingId))
    .innerJoin(salons, eq(salons.id, bookings.salonId))
    .where(within(payments.createdAt))
    .orderBy(sql`${payments.createdAt} desc`)
    .limit(200);
  return [...paid.map((p) => ({ ...p, kind: "Booking" })), ...thanks.map((t) => ({ ...t, back: null, kind: "Tip" }))].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
