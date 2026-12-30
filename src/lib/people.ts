import "server-only";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, reviews, salons, saved, services, stylists, waitlist, type Booking, type Salon, type Stylist, type User } from "@/db/schema";
import { sweepHolds } from "./booking";
import { today } from "./time";

export async function isSaved(user: User | null, kind: "salon" | "look", key: string) {
  if (!user) return false;
  const db = await getDb();
  const rows = await db.select().from(saved).where(and(eq(saved.userId, user.id), eq(saved.kind, kind), eq(saved.key, key)));
  return rows.length > 0;
}

export type Visit = { booking: Booking; salon: Salon; stylist: Stylist; reviewed: boolean };

export async function visits(userId: string, ref?: string): Promise<Visit[]> {
  const db = await getDb();
  const rows = await db
    .select({ booking: bookings, salon: salons, stylist: stylists, review: reviews.id })
    .from(bookings)
    .innerJoin(salons, eq(salons.id, bookings.salonId))
    .innerJoin(stylists, eq(stylists.id, bookings.stylistId))
    .leftJoin(reviews, eq(reviews.bookingId, bookings.id))
    .where(and(eq(bookings.userId, userId), ref ? eq(bookings.ref, ref) : undefined))
    .orderBy(desc(bookings.startsAt));
  return rows.map(({ review, ...r }) => ({ ...r, reviewed: review !== null }));
}

export async function waiting(userId: string) {
  const db = await getDb();
  await sweepHolds(db);
  return db
    .select({ entry: waitlist, salon: salons, service: services })
    .from(waitlist)
    .innerJoin(salons, eq(salons.id, waitlist.salonId))
    .innerJoin(services, eq(services.id, waitlist.serviceId))
    .where(and(eq(waitlist.userId, userId), inArray(waitlist.status, ["waiting", "offered"]), gte(waitlist.day, today("UTC", new Date(Date.now() - 864e5)))))
    .orderBy(waitlist.day);
}
