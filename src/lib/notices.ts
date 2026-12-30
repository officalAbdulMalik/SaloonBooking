import "server-only";
import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db";
import { bookings, memberships, outbox, salons, stylists, users, type Booking, type Salon, type WaitlistRow } from "@/db/schema";
import { emailOn, siteUrl } from "./env";
import { deliver } from "./mail";
import { clock, longDay, money, toLocal } from "./time";

type News = { key: string; to: string; subject: string; body: string; path: string; label: string; expiresAt?: Date };

/** Writes an email to be sent. Goes in the same transaction as the change it is about, so neither happens without the other. */
export async function enqueue(db: Db | Tx, n: News) {
  await db
    .insert(outbox)
    .values({ dedupeKey: n.key, email: n.to, subject: n.subject, body: n.body, link: siteUrl() + n.path, linkLabel: n.label, expiresAt: n.expiresAt })
    .onConflictDoNothing({ target: outbox.dedupeKey });
}

/** Emails are read out of context, so unlike the screens they say am or pm. */
export const when = (at: Date, tz: string) => {
  const l = toLocal(at, tz);
  return `${longDay(l.date)} at ${clock(l.min)} ${l.min < 720 ? "am" : "pm"}`;
};

export async function ownersOf(db: Db | Tx, salonId: string) {
  const rows = await db.select({ email: users.email }).from(memberships).innerJoin(users, eq(users.id, memberships.userId)).where(and(eq(memberships.salonId, salonId), eq(memberships.role, "owner")));
  return rows.map((r) => r.email);
}

type Event = "booked" | "confirmed" | "moved" | "cancelled" | "reminder";

/** Tells the customer, and the salon when it was the customer who did it. */
export async function tell(db: Db | Tx, event: Event, bookingId: string, salon: Salon, by: "customer" | "salon", extra: { refund?: number; kept?: number } = {}) {
  const [row] = await db
    .select({ b: bookings, stylist: stylists.name, user: users })
    .from(bookings)
    .innerJoin(stylists, eq(stylists.id, bookings.stylistId))
    .leftJoin(users, eq(users.id, bookings.userId))
    .where(eq(bookings.id, bookingId));
  if (!row) return;
  const { b, stylist, user } = row;
  const time = when(b.startsAt, salon.timezone);
  const stamp = `${event}:${b.id}:${b.startsAt.getTime()}`;
  const visit = `${b.title} with ${stylist}\n${time}\n${salon.name}, ${salon.address}\nReference ${b.ref}`;
  if (user) {
    const [subject, first] = customerWords(event, b, salon, time, by);
    const cash = (extra.kept ? `\n\nBecause this was after the salon’s cut-off, they keep the ${money(extra.kept)} deposit.` : "") + (extra.refund ? `\n\nYour ${money(extra.refund)}${extra.kept ? "" : " payment"} is on its way back to your card. Banks usually take a few days.` : "");
    await enqueue(db, {
      key: `${stamp}:customer`, to: user.email, subject, body: `${first}\n\n${visit}${cash}${event === "cancelled" ? "" : `\n\nYou can move or cancel for free until ${salon.cancelHours} hours before.`}`,
      path: event === "cancelled" ? `/salons/${salon.slug}/book` : `/bookings/${b.ref}`, label: event === "cancelled" ? "Find another time" : "See your booking",
      expiresAt: event === "reminder" ? b.startsAt : undefined,
    });
  }
  if (by !== "customer" || event === "confirmed" || event === "reminder") return;
  const who = user?.name || user?.email || "A customer";
  const subject = { booked: b.status === "pending" ? `${who} would like to book ${time}` : `${who} booked ${time}`, moved: `${who} moved to ${time}`, cancelled: `${who} cancelled ${time}` }[event];
  const date = toLocal(b.startsAt, salon.timezone).date;
  for (const to of await ownersOf(db, salon.id))
    await enqueue(db, { key: `${stamp}:${to}`, to, subject, body: `${subject}.\n\n${b.title} with ${stylist}${b.note ? `\nTheir note: ${b.note}` : ""}`, path: `/panel/calendar?date=${date}${event === "cancelled" ? "" : `&sel=${b.ref}`}`, label: b.status === "pending" ? "Confirm it" : "Open the calendar" });
}

function customerWords(event: Event, b: Booking, salon: Salon, time: string, by: "customer" | "salon"): [string, string] {
  switch (event) {
    case "booked":
      return b.status === "pending" ? [`Sent to ${salon.name}: ${time}`, "The salon has your request. We’ll email you as soon as they confirm it."] : [`You’re booked: ${time}`, "The chair’s yours."];
    case "confirmed":
      return [`${salon.name} confirmed ${time}`, "The salon has confirmed your visit."];
    case "moved":
      return [`Your visit is now ${time}`, by === "salon" ? `${salon.name} moved your visit. If the new time doesn’t suit you, move it again or cancel.` : "Your visit has moved."];
    case "cancelled":
      return [`Cancelled: ${time}`, by === "salon" ? `We’re sorry, ${salon.name} can’t take this visit.` : "Your visit is cancelled."];
    case "reminder":
      return [`Coming up: ${time}`, "A quick reminder about your visit."];
  }
}

export async function emailWaitlistOffer(tx: Tx, w: WaitlistRow, salon: Salon, service: string) {
  const [user] = await tx.select().from(users).where(eq(users.id, w.userId));
  if (!user?.prefs.waitlist || !w.offerStartsAt || !w.offerExpiresAt) return;
  const time = when(w.offerStartsAt, salon.timezone);
  await enqueue(tx, {
    key: `offer:${w.id}:${w.offerStartsAt.getTime()}`, to: user.email, subject: `A time just opened: ${time}`,
    body: `${service} at ${salon.name}, ${time}.

It’s held for you until ${when(w.offerExpiresAt, salon.timezone).split(" at ")[1]}. After that we offer it to the next person.`,
    path: "/bookings", label: "Take it or pass", expiresAt: w.offerExpiresAt,
  });
}

const DAY = 864e5;

/** The day before a visit, for people who asked for reminders. */
export async function remind(db: Db, now = new Date()) {
  const rows = await db
    .select({ b: bookings, salon: salons })
    .from(bookings)
    .innerJoin(salons, eq(salons.id, bookings.salonId))
    .innerJoin(users, eq(users.id, bookings.userId))
    .where(and(eq(bookings.status, "confirmed"), gt(bookings.startsAt, now), lt(bookings.startsAt, new Date(now.getTime() + DAY)), sql`${bookings.createdAt} < ${bookings.startsAt} - interval '1 day'`, sql`${users.prefs}->>'reminders' = 'true'`, sql`NOT EXISTS (SELECT 1 FROM outbox o WHERE o.dedupe_key = 'reminder:' || ${bookings.id} || ':' || (extract(epoch from ${bookings.startsAt}) * 1000)::bigint || ':customer')`));
  for (const { b, salon } of rows) await tell(db, "reminder", b.id, salon, "salon");
}

/** Six weeks after a cut, once, if nothing else is booked. */
export async function nudgeTrims(db: Db, now = new Date()) {
  const ago = (weeks: number) => new Date(now.getTime() - weeks * 7 * DAY);
  const rows = await db
    .select({ b: bookings, salon: salons, email: users.email })
    .from(bookings)
    .innerJoin(salons, and(eq(salons.id, bookings.salonId), eq(salons.status, "live")))
    .innerJoin(users, and(eq(users.id, bookings.userId), eq(users.paused, false)))
    .where(and(eq(bookings.status, "done"), lt(bookings.startsAt, ago(6)), gt(bookings.startsAt, ago(7)), sql`${users.prefs}->>'trim' = 'true'`, sql`EXISTS (SELECT 1 FROM services s WHERE s.id = ANY(${bookings.serviceIds}) AND s.active AND s.category IN ('Hair','Barber','Colour'))`, sql`NOT EXISTS (SELECT 1 FROM bookings later WHERE later.user_id = ${bookings.userId} AND later.starts_at > ${bookings.startsAt} AND later.status <> 'cancelled')`, sql`NOT EXISTS (SELECT 1 FROM outbox o WHERE o.dedupe_key = 'trim:' || ${bookings.id})`))
    .limit(100);
  for (const { b, salon, email } of rows)
    await enqueue(db, { key: `trim:${b.id}`, to: email, subject: `Six weeks since ${salon.name}`, body: `It’s been about six weeks since your ${b.title.charAt(0).toLowerCase() + b.title.slice(1)} at ${salon.name}. If it’s starting to grow out, here’s what they have open.

You can turn these off under Messages from us in your profile.`, path: `/salons/${salon.slug}/book?services=${b.serviceIds.join(",")}`, label: "See open times" });
}

const TRIES = 5;

/** Sends what is waiting. Rows are claimed first, so two servers never send the same one. */
export async function flushOutbox(db: Db, now = new Date()): Promise<number> {
  if (!emailOn()) {
    // Without an email service there is nothing to send with, and old news shouldn't go out in a burst once there is.
    await db.update(outbox).set({ status: "skipped" }).where(inArray(outbox.status, ["queued", "sending"]));
    return 0;
  }
  await db.update(outbox).set({ status: "skipped" }).where(and(eq(outbox.status, "queued"), sql`${outbox.expiresAt} < ${now.toISOString()}::timestamptz`));
  const claimed = await db
    .update(outbox)
    .set({ status: "sending", attempts: sql`${outbox.attempts} + 1`, tryAfter: new Date(now.getTime() + 5 * 60000) })
    .where(sql`${outbox.id} IN (SELECT id FROM outbox WHERE status IN ('queued','sending') AND try_after <= ${now.toISOString()}::timestamptz AND attempts < ${TRIES} ORDER BY created_at LIMIT 25 FOR UPDATE SKIP LOCKED)`)
    .returning();
  let sent = 0;
  for (const m of claimed) {
    const ok = await deliver({ to: m.email, subject: m.subject, body: m.body, link: m.link, linkLabel: m.linkLabel }, m.id);
    if (ok) sent++;
    await db
      .update(outbox)
      .set(ok ? { status: "sent" } : { status: m.attempts >= TRIES ? "failed" : "queued", tryAfter: new Date(now.getTime() + 2 ** m.attempts * 60000) })
      .where(eq(outbox.id, m.id));
  }
  return sent;
}
