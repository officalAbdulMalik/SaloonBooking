import "server-only";
import { randomInt } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, lt } from "drizzle-orm";
import type { Db, Tx } from "@/db";
import {
  bookings,
  chairTime,
  clients,
  payments,
  platformSettings,
  salons,
  services,
  users,
  waitlist,
  type Booking,
  type BookingSource,
  type Salon,
  type Service,
  type User,
  type WaitlistRow,
} from "@/db/schema";
import { busySpans, depositFor, fitsAt, partsOf, totalMin, type Part } from "./availability";
import { emailWaitlistOffer, tell } from "./notices";
import { canDo, dayKey, earliest, loadChairs, loadDays, startsFor } from "./schedule";
import { toInstant, toLocal } from "./time";

/** A problem the person can do something about. Its message is written for them. */
export class BookingError extends Error {}
/** How long an unpaid visit keeps its time. Stripe’s payment pages stay open for at least 30 minutes. */
export const PAY_MINUTES = 35;
const TAKEN = "Someone just took that time. Pick another open piece.";

const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const newRef = () => "SB-" + Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join("");

function isOverlap(e: unknown): boolean {
  for (let x = e as { code?: string; cause?: unknown } | undefined; x; x = x.cause as typeof x) if (x.code === "23P01") return true;
  return false;
}
async function orTaken<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (e) {
    if (isOverlap(e)) throw new BookingError(TAKEN);
    throw e;
  }
}

export function describe(picked: Service[]) {
  const [first, ...rest] = picked.map((s) => s.name);
  return [first, ...rest.map((n) => n.charAt(0).toLowerCase() + n.slice(1))].join(", ").replace(/, ([^,]*)$/, " and $1");
}

async function hold(tx: Tx, stylistId: string, date: string, start: number, parts: Part[], salon: Salon, link: { bookingId?: string; waitlistId?: string }) {
  await tx.insert(chairTime).values(
    busySpans(parts, start, salon.openDeveloping).map((s) => ({
      stylistId,
      startsAt: toInstant(date, s.start, salon.timezone),
      endsAt: toInstant(date, s.end, salon.timezone),
      ...link,
    })),
  );
}

/** Services in the order asked for, all belonging to this salon. */
async function pick(tx: Tx, salonId: string, ids: string[]) {
  const wanted = [...new Set(ids)];
  if (!wanted.length) throw new BookingError("Add a service first.");
  const rows = await tx
    .select()
    .from(services)
    .where(and(eq(services.salonId, salonId), eq(services.active, true), inArray(services.id, wanted)));
  if (rows.length !== wanted.length) throw new BookingError("One of those services is no longer offered.");
  return wanted.map((id) => rows.find((r) => r.id === id)!);
}

async function clientFor(tx: Tx, salonId: string, user: User) {
  const [row] = await tx
    .insert(clients)
    .values({ salonId, userId: user.id, name: user.name || user.email, phone: user.phone, email: user.email })
    .onConflictDoUpdate({ target: [clients.salonId, clients.userId], set: { name: user.name || user.email, phone: user.phone } })
    .returning();
  return row;
}

export type NewBooking = {
  salon: Salon;
  serviceIds: string[];
  stylistId: string;
  date: string;
  start: number;
  note?: string;
  source: BookingSource;
  /** Either a signed-in customer, or someone the salon wrote in at the desk. */
  user?: User;
  walkIn?: { clientId?: string; name: string; phone: string };
  /** Ask for the salon’s deposit. The visit then holds its time as unpaid until the money arrives. */
  deposit?: boolean;
  /** Pay the whole price now instead of only the deposit. */
  payAll?: boolean;
};

export async function createBooking(db: Db, b: NewBooking, now = new Date()): Promise<Booking> {
  if (b.user?.paused) throw new BookingError("Your account is paused. Write to us from the help page.");
  if (b.user && b.salon.status !== "live") throw new BookingError("This salon isn’t taking bookings right now.");
  await sweepHolds(db, now);
  return orTaken(db.transaction((tx) => insertBooking(tx, b, now)));
}

async function insertBooking(tx: Tx, b: NewBooking, now: Date): Promise<Booking> {
  const { salon } = b;
  const picked = await pick(tx, salon.id, b.serviceIds);
  const parts = partsOf(picked);
  const minutes = totalMin(parts);
  const chair = (await loadChairs(tx, [salon.id])).find((c) => c.id === b.stylistId);
  if (!chair || !canDo(chair, b.serviceIds)) throw new BookingError("That stylist doesn’t do every service you picked.");

  const day = (await loadDays(tx, [chair], [b.date], salon.timezone)).get(dayKey(chair.id, b.date))!;
  if (!fitsAt(day.hours, day.busy, parts, b.start, salon.openDeveloping)) throw new BookingError(TAKEN);
  if (b.user) {
    const from = b.source === "waitlist" ? 0 : earliest(salon, b.date, now);
    if (from === null || b.start < from) throw new BookingError("That time is outside this salon’s booking window. Pick another open piece.");
  }

  let clientId = b.walkIn?.clientId;
  let userId: string | null = b.user?.id ?? null;
  if (b.user) clientId = (await clientFor(tx, salon.id, b.user)).id;
  else if (clientId) {
    const [known] = await tx.select().from(clients).where(and(eq(clients.id, clientId), eq(clients.salonId, salon.id)));
    if (!known) throw new BookingError("That client isn’t on your list.");
    userId = known.userId;
  } else if (b.walkIn) {
    const [row] = await tx.insert(clients).values({ salonId: salon.id, name: b.walkIn.name, phone: b.walkIn.phone }).returning();
    clientId = row.id;
  }

  const total = picked.reduce((n, s) => n + s.priceCents, 0);
  const asked = b.user && b.deposit ? depositFor(salon, minutes, total) : 0;
  const deposit = asked && b.payAll ? total : asked;
  const [row] = await tx
    .insert(bookings)
    .values({
      ref: newRef(),
      salonId: salon.id,
      stylistId: chair.id,
      clientId: clientId!,
      userId,
      title: describe(picked),
      serviceIds: b.serviceIds,
      lines: picked.map((s) => ({ name: s.name, cents: s.priceCents })),
      parts,
      startsAt: toInstant(b.date, b.start, salon.timezone),
      endsAt: toInstant(b.date, b.start + minutes, salon.timezone),
      totalCents: total,
      depositCents: deposit,
      payBy: deposit ? new Date(now.getTime() + PAY_MINUTES * 60000) : null,
      status: deposit ? "unpaid" : b.user && !salon.autoConfirm && b.source !== "waitlist" ? "pending" : "confirmed",
      source: b.source,
      note: b.note ?? "",
    })
    .returning();
  await hold(tx, chair.id, b.date, b.start, parts, salon, { bookingId: row.id });
  if (b.user && !deposit) await tell(tx, "booked", row.id, salon, "customer");
  return row;
}

export const isUpcoming = (b: Pick<Booking, "status" | "startsAt">, now = new Date()) =>
  (b.status === "confirmed" || b.status === "pending") && b.startsAt > now;

export const freeToChange = (b: Pick<Booking, "startsAt">, salon: Pick<Salon, "cancelHours">, now = new Date()) =>
  b.startsAt.getTime() - now.getTime() >= salon.cancelHours * 36e5;

export async function moveBooking(
  db: Db,
  { booking, salon, date, start, stylistId, by }: { booking: Booking; salon: Salon; date: string; start: number; stylistId: string; by: "customer" | "salon" },
  now = new Date(),
) {
  if (!isUpcoming(booking, now)) throw new BookingError("This booking can’t be moved any more.");
  if (by === "customer" && !freeToChange(booking, salon, now)) throw new BookingError("It’s past the salon’s cut-off, so call them to move it.");
  await sweepHolds(db, now);
  const old = toLocal(booking.startsAt, salon.timezone);
  await orTaken(
    db.transaction(async (tx) => {
      const chair = (await loadChairs(tx, [salon.id])).find((c) => c.id === stylistId);
      if (!chair || !canDo(chair, booking.serviceIds)) throw new BookingError("That stylist doesn’t do every service in this visit.");
      const day = (await loadDays(tx, [chair], [date], salon.timezone, booking.id)).get(dayKey(chair.id, date))!;
      const from = by === "customer" ? earliest(salon, date, now) : 0;
      if (from === null || start < from || !fitsAt(day.hours, day.busy, booking.parts, start, salon.openDeveloping)) throw new BookingError(TAKEN);
      if (toInstant(date, start, salon.timezone) <= now) throw new BookingError("Pick a time that hasn’t passed.");
      await tx.delete(chairTime).where(eq(chairTime.bookingId, booking.id));
      await tx
        .update(bookings)
        .set({
          stylistId,
          startsAt: toInstant(date, start, salon.timezone),
          endsAt: toInstant(date, start + totalMin(booking.parts), salon.timezone),
        })
        .where(eq(bookings.id, booking.id));
      await hold(tx, stylistId, date, start, booking.parts, salon, { bookingId: booking.id });
      await tell(tx, "moved", booking.id, salon, by);
    }),
  );
  await offerGaps(db, salon, old.date, now);
}

export async function cancelBooking(db: Db, booking: Booking, salon: Salon, by: "customer" | "salon", now = new Date()) {
  if (!isUpcoming(booking, now)) throw new BookingError("This booking can’t be cancelled any more.");
  await db.transaction(async (tx) => {
    const late = by === "customer" && !freeToChange(booking, salon, now);
    const done = await tx
      .update(bookings)
      .set({ status: "cancelled", lateCancel: late })
      .where(and(eq(bookings.id, booking.id), inArray(bookings.status, ["confirmed", "pending"])))
      .returning();
    if (!done.length) throw new BookingError("This booking can’t be cancelled any more.");
    // A request the salon never accepted always gets its deposit back.
    const { kept, refund } = late && booking.status === "confirmed" ? await keepDeposit(tx, booking.id) : { kept: 0, refund: await owe(tx, [booking.id]) };
    await tell(tx, "cancelled", booking.id, salon, by, { refund, kept });
    await tx.delete(chairTime).where(eq(chairTime.bookingId, booking.id));
  });
  await offerGaps(db, salon, toLocal(booking.startsAt, salon.timezone).date, now);
}

/** The salon keeps the deposit after a late cancellation or a missed visit. Whatever was paid on top goes back. */
export async function keepDeposit(tx: Tx, bookingId: string) {
  const [p] = await tx.select().from(payments).where(and(eq(payments.bookingId, bookingId), eq(payments.status, "paid"))).for("update");
  if (!p) return { kept: 0, refund: 0 };
  const kept = Math.min(p.keepCents ?? p.cents, p.cents);
  if (kept < p.cents) await tx.update(payments).set({ status: "refund_due", refundCents: p.cents - kept, updatedAt: new Date() }).where(eq(payments.id, p.id));
  return { kept, refund: p.cents - kept };
}
/** Marks deposits to go back. The refund itself is sent afterwards, and tried again until it works. */
async function owe(tx: Tx, bookingIds: string[]) {
  const rows = await tx.update(payments).set({ status: "refund_due", updatedAt: new Date() }).where(and(inArray(payments.bookingId, bookingIds), eq(payments.status, "paid"))).returning();
  return rows.reduce((n, p) => n + p.cents, 0);
}

/** Holds one start for one person on the waitlist and tells them. False when they are no longer waiting. */
async function offer(db: Db, w: WaitlistRow, service: Service, salon: Salon, stylistId: string, start: number, now: Date) {
  const [settings] = await db.select().from(platformSettings);
  return db.transaction(async (tx) => {
    const [mine] = await tx
      .update(waitlist)
      .set({ status: "offered", offerStylistId: stylistId, offerStartsAt: toInstant(w.day, start, salon.timezone), offerExpiresAt: new Date(now.getTime() + settings.offerHoldMin * 60000) })
      .where(and(eq(waitlist.id, w.id), eq(waitlist.status, "waiting")))
      .returning();
    if (!mine) return false;
    await hold(tx, stylistId, w.day, start, partsOf([service]), salon, { waitlistId: w.id });
    await emailWaitlistOffer(tx, mine, salon, service.name);
    return true;
  });
}

/** Someone at the salon choosing who gets a gap, instead of the next in line. */
export async function offerTo(db: Db, salon: Salon, { waitlistId, stylistId, start }: { waitlistId: string; stylistId: string; start: number }, now = new Date()) {
  if (salon.status !== "live") throw new BookingError("Your salon isn’t taking bookings right now.");
  await sweepHolds(db, now);
  const [row] = await db.select({ w: waitlist, service: services }).from(waitlist).innerJoin(services, eq(services.id, waitlist.serviceId)).where(and(eq(waitlist.id, waitlistId), eq(waitlist.salonId, salon.id), eq(waitlist.status, "waiting"), eq(services.active, true)));
  if (!row) throw new BookingError("They aren’t waiting any more.");
  const { w, service } = row;
  const parts = partsOf([service]);
  const chair = (await loadChairs(db, [salon.id])).find((c) => c.id === stylistId);
  if (!chair || !canDo(chair, [service.id])) throw new BookingError(`This chair doesn’t do ${service.name.toLowerCase()}.`);
  const day = (await loadDays(db, [chair], [w.day], salon.timezone)).get(dayKey(chair.id, w.day))!;
  if (start < w.fromMin || start + totalMin(parts) > w.toMin) throw new BookingError("That’s outside the hours they could make.");
  if (toInstant(w.day, start, salon.timezone) <= now || !fitsAt(day.hours, day.busy, parts, start, salon.openDeveloping)) throw new BookingError("That piece isn’t open any more.");
  if (!(await orTaken(offer(db, w, service, salon, chair.id, start, now)))) throw new BookingError("They aren’t waiting any more.");
}

/** Offers open time on this date to people waiting for it, first come first served, and holds it while they decide. */
export async function offerGaps(db: Db, salon: Salon, date: string, now = new Date()): Promise<number> {
  if (!salon.offerWaitlist || salon.status !== "live") return 0;
  const waiting = await db
    .select()
    .from(waitlist)
    .where(and(eq(waitlist.salonId, salon.id), eq(waitlist.day, date), eq(waitlist.status, "waiting")))
    .orderBy(asc(waitlist.createdAt));
  if (!waiting.length) return 0;
  const chairs = await loadChairs(db, [salon.id]);
  let offered = 0;
  for (const w of waiting) {
    const [service] = await db.select().from(services).where(and(eq(services.id, w.serviceId), eq(services.active, true)));
    if (!service) continue;
    const parts = partsOf([service]);
    const able = chairs.filter((c) => canDo(c, [service.id]));
    const days = await loadDays(db, able, [date], salon.timezone);
    // Waitlist offers go out even inside the usual notice, because the person asked to hear about them.
    const rules = { ...salon, minNoticeMin: 30 };
    const found = able
      .flatMap((c) => startsFor(rules, days.get(dayKey(c.id, date)), parts, date, now).map((start) => ({ c, start })))
      .filter((x) => x.start >= w.fromMin && x.start + totalMin(parts) <= w.toMin)
      .sort((a, b) => a.start - b.start)[0];
    if (!found) continue;
    try {
      if (await offer(db, w, service, salon, found.c.id, found.start, now)) offered++;
    } catch (e) {
      if (!isOverlap(e)) throw e;
    }
  }
  return offered;
}

/** Visits nobody closed by hand count as finished once their time is up, unanswered requests lapse, and unpaid visits let go of their time. */
async function settleVisits(db: Db, now: Date) {
  await db.update(bookings).set({ status: "done" }).where(and(inArray(bookings.status, ["confirmed", "arrived"]), lt(bookings.endsAt, now)));
  await db.transaction(async (tx) => {
    const lapsed = await tx.update(bookings).set({ status: "cancelled" }).where(and(eq(bookings.status, "pending"), lt(bookings.startsAt, now))).returning();
    if (lapsed.length) await owe(tx, lapsed.map((b) => b.id));
  });
  const unpaid = await db.transaction(async (tx) => {
    const rows = await tx.update(bookings).set({ status: "cancelled", payBy: null }).where(and(eq(bookings.status, "unpaid"), lt(bookings.payBy, now))).returning();
    if (rows.length) await tx.delete(chairTime).where(inArray(chairTime.bookingId, rows.map((b) => b.id)));
    return rows;
  });
  for (const b of unpaid) {
    const [salon] = await db.select().from(salons).where(eq(salons.id, b.salonId));
    await offerGaps(db, salon, toLocal(b.startsAt, salon.timezone).date, now);
  }
}

/** Lets go of offers nobody answered in time and passes the gap to the next person. */
export async function sweepHolds(db: Db, now = new Date()) {
  await settleVisits(db, now);
  const late = await db
    .update(waitlist)
    .set({ status: "passed" })
    .where(and(eq(waitlist.status, "offered"), isNotNull(waitlist.offerExpiresAt), lt(waitlist.offerExpiresAt, now)))
    .returning();
  if (!late.length) return;
  await db.delete(chairTime).where(inArray(chairTime.waitlistId, late.map((l) => l.id)));
  const seen = new Set<string>();
  for (const l of late) {
    if (seen.has(l.salonId + l.day)) continue;
    seen.add(l.salonId + l.day);
    const [salon] = await db.select().from(salons).where(eq(salons.id, l.salonId));
    if (salon) await offerGaps(db, salon, l.day, now);
  }
}

export async function answerOffer(db: Db, waitlistId: string, user: User, take: boolean, now = new Date()): Promise<Booking | null> {
  await sweepHolds(db, now);
  const [w] = await db.select().from(waitlist).where(and(eq(waitlist.id, waitlistId), eq(waitlist.userId, user.id)));
  if (!w || w.status !== "offered" || !w.offerStartsAt || !w.offerStylistId) throw new BookingError("That offer has run out.");
  const [salon] = await db.select().from(salons).where(eq(salons.id, w.salonId));
  if (take && (user.paused || salon.status !== "live")) throw new BookingError("This salon isn’t taking bookings right now.");
  const at = toLocal(w.offerStartsAt, salon.timezone);
  const booked = await orTaken(
    db.transaction(async (tx) => {
      const mine = await tx
        .update(waitlist)
        .set({ status: take ? "accepted" : "passed" })
        .where(and(eq(waitlist.id, w.id), eq(waitlist.status, "offered")))
        .returning();
      if (!mine.length) throw new BookingError("That offer has run out.");
      await tx.delete(chairTime).where(eq(chairTime.waitlistId, w.id));
      if (!take) return null;
      return insertBooking(
        tx,
        { salon, serviceIds: [w.serviceId], stylistId: w.offerStylistId!, date: at.date, start: at.min, source: "waitlist", user },
        now,
      );
    }),
  );
  if (!take) await offerGaps(db, salon, at.date, now);
  return booked;
}

export async function findUser(db: Db, id: string) {
  const [u] = await db.select().from(users).where(eq(users.id, id));
  return u;
}
