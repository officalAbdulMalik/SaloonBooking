import "server-only";
import { and, count, eq, inArray, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { bookings, chairTime, payments, salons, stylists, tips, type Booking, type Salon, type User } from "@/db/schema";
import { depositFor, totalMin } from "./availability";
import { offerGaps, PAY_MINUTES } from "./booking";
import { paymentsOn, siteUrl } from "./env";
import { tell } from "./notices";
import { createCheckout, expireCheckout, getCheckout, refund } from "./stripe";
import { toLocal } from "./time";

const nowSet = () => ({ updatedAt: new Date() });

/** Opens a payment page for a visit that is holding its time. */
export async function startPayment(db: Db, booking: Booking, salon: Salon, user: User, back = `/bookings/${booking.ref}`): Promise<string> {
  const deposit = depositFor(salon, totalMin(booking.parts), booking.totalCents);
  const all = booking.depositCents >= booking.totalCents;
  const page = await createCheckout({
    key: `pay-${booking.id}`,
    bookingId: booking.id,
    ref: booking.ref,
    title: `${all ? "" : "Deposit for "}${booking.title} at ${salon.name}`,
    cents: booking.depositCents,
    account: salon.stripeAccount!,
    email: user.email,
    expiresAt: new Date(booking.createdAt.getTime() + (PAY_MINUTES - 3) * 60000),
    back: siteUrl() + back,
  });
  if (!page.url) throw new Error("Stripe gave no payment page");
  await db.insert(payments).values({ bookingId: booking.id, sessionId: page.id, url: page.url, cents: booking.depositCents, keepCents: Math.min(deposit, booking.depositCents) }).onConflictDoNothing();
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
  if (!known) return settleTip(db, sessionId);
  if (known.status !== "open") return;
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
  const thanks = await db.select().from(tips).where(and(eq(tips.status, "open"), lt(tips.createdAt, new Date(now.getTime() - 60000)))).limit(50);
  for (const p of [...open, ...thanks]) await settlePayment(db, p.sessionId).catch((e) => console.error("Payment check failed:", (e as Error).message));
}

export async function sendRefunds(db: Db) {
  const due = await db.select().from(payments).where(eq(payments.status, "refund_due")).limit(50);
  for (const p of due) {
    try {
      const r = await refund(p.intentId!, p.id, p.refundCents);
      if (r.status === "failed" || r.status === "canceled") throw new Error(`refund ${r.status}`);
      await db.update(payments).set({ status: "refunded", ...nowSet() }).where(eq(payments.id, p.id));
    } catch (e) {
      console.error("Refund will be tried again:", (e as Error).message);
    }
  }
}

/** What the salon still holds of a payment: nothing, the deposit, or all of it. */
export const heldOf = (p?: { status: string; cents: number; refundCents: number | null }) => (!p || p.status === "open" || p.status === "expired" ? 0 : p.status === "paid" ? p.cents : p.cents - (p.refundCents ?? p.cents));
/** What went back, or is about to. */
export const returnedOf = (p?: { status: string; cents: number; refundCents: number | null }) => (p?.status === "refund_due" || p?.status === "refunded" ? (p.refundCents ?? p.cents) : 0);

/** Whether a finished visit can still get a tip. Tips need a salon that Stripe can pay. */
export const canTip = (b: Pick<Booking, "status">, salon: Pick<Salon, "takesDeposits" | "stripeAccount">, tipped: number) => paymentsOn() && b.status === "done" && salon.takesDeposits && Boolean(salon.stripeAccount) && !tipped;

export async function tipsOf(db: Db, bookingIds: string[]) {
  const rows = bookingIds.length ? await db.select().from(tips).where(and(inArray(tips.bookingId, bookingIds), eq(tips.status, "paid"))) : [];
  const sums = new Map<string, number>();
  for (const t of rows) sums.set(t.bookingId, (sums.get(t.bookingId) ?? 0) + t.cents);
  return sums;
}

/** Opens a payment page for a tip. Null when this visit has already had one. */
export async function startTip(db: Db, booking: Booking, salon: Salon, user: User, cents: number, back = `/bookings/${booking.ref}`): Promise<string | null> {
  // Close any page they walked away from, so one visit can't be tipped twice by accident.
  for (const old of await db.select().from(tips).where(and(eq(tips.bookingId, booking.id), eq(tips.status, "open")))) {
    await expireCheckout(old.sessionId).catch(() => {}); // fails when it was paid, which the next line finds out
    await settleTip(db, old.sessionId);
  }
  if ((await tipsOf(db, [booking.id])).size) return null;
  const [stylist] = await db.select().from(stylists).where(eq(stylists.id, booking.stylistId));
  const [{ n }] = await db.select({ n: count() }).from(tips).where(eq(tips.bookingId, booking.id));
  const page = await createCheckout({
    key: `tip-${booking.id}-${n}`, bookingId: booking.id, ref: booking.ref, title: `Tip for ${stylist.name} at ${salon.name}`, cents, account: salon.stripeAccount!, email: user.email,
    expiresAt: new Date(Date.now() + 60 * 60000), back: siteUrl() + back,
  });
  if (!page.url) throw new Error("Stripe gave no payment page");
  await db.insert(tips).values({ bookingId: booking.id, stylistId: booking.stylistId, sessionId: page.id, cents }).onConflictDoNothing();
  return page.url;
}

async function settleTip(db: Db, sessionId: string) {
  const [tip] = await db.select().from(tips).where(eq(tips.sessionId, sessionId));
  if (tip?.status !== "open") return;
  const page = await getCheckout(sessionId);
  const status = page.payment_status === "paid" ? "paid" : page.status === "expired" ? "expired" : null;
  if (status) await db.update(tips).set({ status, ...nowSet() }).where(and(eq(tips.id, tip.id), eq(tips.status, "open")));
}

/** Looks again at a tip that was being paid when the app was last open. */
export async function settleTips(db: Db, bookingId: string) {
  for (const t of await db.select().from(tips).where(and(eq(tips.bookingId, bookingId), eq(tips.status, "open")))) await settleTip(db, t.sessionId).catch((e) => console.error("Tip check failed:", (e as Error).message));
}

export async function depositOf(db: Db, bookingIds: string[]) {
  const rows = bookingIds.length ? await db.select().from(payments).where(inArray(payments.bookingId, bookingIds)) : [];
  return new Map(rows.map((r) => [r.bookingId, r]));
}
