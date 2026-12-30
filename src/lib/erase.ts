import "server-only";
import { and, eq, gt, inArray, ne, or } from "drizzle-orm";
import type { Db } from "@/db";
import { bookings, clients, contactMessages, memberships, outbox, reviews, salons, stylistInvites, users, type User } from "@/db/schema";

/** Why this account can't go yet, in words for the person asking. */
export async function cannotErase(db: Db, user: User, now = new Date()): Promise<string | null> {
  if (user.role === "admin") return "This is an admin account. Take its email out of the site’s admin list first.";
  const owned = await db.select({ id: salons.id, name: salons.name }).from(memberships).innerJoin(salons, eq(salons.id, memberships.salonId)).where(and(eq(memberships.userId, user.id), eq(memberships.role, "owner")));
  for (const salon of owned) {
    const others = await db.select({ id: memberships.userId }).from(memberships).where(and(eq(memberships.salonId, salon.id), eq(memberships.role, "owner"), ne(memberships.userId, user.id))).limit(1);
    if (!others.length) return `You run ${salon.name}. Write to us from the help page and we’ll close the salon with you first, so nobody turns up to a locked door.`;
  }
  const [ahead] = await db.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.userId, user.id), or(inArray(bookings.status, ["unpaid", "arrived"]), and(inArray(bookings.status, ["pending", "confirmed"]), gt(bookings.startsAt, now))))).limit(1);
  return ahead ? "You still have a visit booked. Cancel it first, so the salon knows and any deposit is settled." : null;
}

/**
 * Forgets a person. Their sessions, saved things, waitlist places, chats and photos go with the account.
 * Salons keep the visit itself, its date and its price, with nobody's name on it.
 */
export async function eraseUser(db: Db, user: User) {
  await db.transaction(async (tx) => {
    await tx.update(clients).set({ name: "Deleted customer", phone: "", email: "", notes: "" }).where(eq(clients.userId, user.id));
    await tx.update(bookings).set({ note: "" }).where(eq(bookings.userId, user.id));
    await tx.delete(reviews).where(eq(reviews.userId, user.id));
    await tx.delete(contactMessages).where(eq(contactMessages.email, user.email));
    await tx.delete(stylistInvites).where(eq(stylistInvites.email, user.email));
    await tx.delete(outbox).where(eq(outbox.email, user.email));
    await tx.delete(users).where(eq(users.id, user.id));
  });
}
