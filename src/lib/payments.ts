import "server-only";
import { and, eq, inArray, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { bookings, chairTime, payments, salons, type Booking, type Salon, type User } from "@/db/schema";
import { offerGaps, PAY_MINUTES } from "./booking";
import { siteUrl } from "./env";
import { tell } from "./notices";
import { createCheckout, expireCheckout, getCheckout, refund } from "./stripe";
import { toLocal } from "./time";

const nowSet = () => ({ updatedAt: new Date() });

/** Opens a payment page for a visit that is holding its time. */
export async function startPayment(db: Db, booking: Booking, salon: Salon, user: User, back = `/bookings/${booking.ref}`): Promise<string> {
  const page = await createCheckout({
    bookingId: booking.id,
    ref: booking.ref,
    title: `Deposit for ${booking.title} at ${salon.name}`,
    cents: booking.depositCents,
    account: salon.stripeAccount!,
    email: user.email,
    expiresAt: new Date(booking.createdAt.getTime() + (PAY_MINUTES - 3) * 60000),
    back: siteUrl() + back,
  });
  if (!page.url) throw new Error("Stripe gave no payment page");
  await db.insert(payments).values({ bookingId: booking.id, sessionId: page.id, url: page.url, cents: booking.depositCents }).onConflictDoNothing();
  return page.url;
}

/** When the payment page can't be opened the visit goes ahead without a deposit, so an outage never costs the salon a customer. */
export async function skipDeposit(db: Db, booking: Booking, salon: Salon) {
  await db.transaction(async (tx) => {
    const [b] = await tx.update(bookings).set({ status: salon.autoConfirm ? "confirmed" : "pending", depositCents: 0, payBy: null }).where(and(eq(bookings.id, booking.id), eq(bookings.status, "unpaid"))).returning();
    if (b) await tell(tx, "booked", b.id, salon, "customer");
  });
}

/** Asks Stripe how a payment went and brings the booking in line. Safe to call any number of times. */
export async function settlePayment(db: Db, sessionId: string) {
  const [known] = await db.select().from(payments).where(eq(payments.sessionId, sessionId));
  if (!known || known.status !== "open") return;
  const page = await getCheckout(sessionId);
  if (page.payment_status === "paid") {
    await db.transaction(async (tx) => {
      const [b] = await tx.select().from(bookings).where(eq(bookings.id, known.bookingId)).for("update");
      const held = b.status === "unpaid";
      const mine = await tx.update(payments).set({ status: held ? "paid" : "refund_due", intentId: page.payment_intent, ...nowSet() }).where(and(eq(payments.id, known.id), eq(payments.status, "open"))).returning();
      if (!mine.length || !held) return;
      const [salon] = await tx.select().from(salons).where(eq(salons.id, b.salonId));
      await tx.update(bookings).set({ status: salon.autoConfirm ? "confirmed" : "pending", payBy: null }).where(eq(bookings.id, b.id));
      await tell(tx, "booked", b.id, salon, "customer");
    });
  } else if (page.status === "expired") {
    await db.update(payments).set({ status: "expired", ...nowSet() }).where(and(eq(payments.id, known.id), eq(payments.status, "open")));
    await letGo(db, known.bookingId);
  }
}

/** Frees the time of a visit nobody paid for. */
export async function letGo(db: Db, bookingId: string) {
  const [gone] = await db.transaction(async (tx) => {
    const rows = await tx.update(bookings).set({ status: "cancelled", payBy: null }).where(and(eq(bookings.id, bookingId), eq(bookings.status, "unpaid"))).returning();
    if (rows.length) await tx.delete(chairTime).where(eq(chairTime.bookingId, bookingId));
    return rows;
  });
  if (!gone) return;
  const [salon] = await db.select().from(salons).where(eq(salons.id, gone.salonId));
  await offerGaps(db, salon, toLocal(gone.startsAt, salon.timezone).date);
}

export async function dropUnpaid(db: Db, booking: Booking) {
  await letGo(db, booking.id);
  const [p] = await db.select().from(payments).where(and(eq(payments.bookingId, booking.id), eq(payments.status, "open")));
  // If they paid in another tab a moment ago this fails, and the next check finds the payment and returns it.
  if (p) await expireCheckout(p.sessionId).then(() => settlePayment(db, p.sessionId)).catch(() => {});
}

/** Catches payments whose news never reached us. */
export async function checkOpenPayments(db: Db, now = new Date()) {
  const open = await db.select().from(payments).where(and(eq(payments.status, "open"), lt(payments.createdAt, new Date(now.getTime() - 60000)))).limit(50);
  for (const p of open) await settlePayment(db, p.sessionId).catch((e) => console.error("Payment check failed:", (e as Error).message));
}

export async function sendRefunds(db: Db) {
  const due = await db.select().from(payments).where(eq(payments.status, "refund_due")).limit(50);
  for (const p of due) {
    try {
      const r = await refund(p.intentId!, p.id);
      if (r.status === "failed" || r.status === "canceled") throw new Error(`refund ${r.status}`);
      await db.update(payments).set({ status: "refunded", ...nowSet() }).where(eq(payments.id, p.id));
    } catch (e) {
      console.error("Refund will be tried again:", (e as Error).message);
    }
  }
}

export async function depositOf(db: Db, bookingIds: string[]) {
  const rows = bookingIds.length ? await db.select().from(payments).where(inArray(payments.bookingId, bookingIds)) : [];
  return new Map(rows.map((r) => [r.bookingId, r]));
}
