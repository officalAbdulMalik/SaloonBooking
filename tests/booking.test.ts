import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connect, migrate, type Db } from "@/db";
import { bookings, chairTime, salons, services, stylistHours, stylists, stylistServices, users, waitlist, type Salon, type User } from "@/db/schema";
import { answerOffer, cancelBooking, createBooking, moveBooking, sweepHolds } from "@/lib/booking";
import { toLocal } from "@/lib/time";

let raw: Awaited<ReturnType<typeof connect>>;
let db: Db;
let salon: Salon;
let ama: string, colour: string, trim: string;
let maya: User, noor: User;
const now = new Date("2027-01-12T15:00:00Z"); // Tuesday, 10:00 in New York
const day = "2027-01-14";

beforeAll(async () => {
  raw = await connect({});
  db = raw.db;
  await migrate(raw);
});
afterAll(() => raw.close());

beforeEach(async () => {
  await raw.exec("TRUNCATE users, salons CASCADE");
  [salon] = await db.insert(salons).values({ slug: "s", name: "Copper & Comb", area: "Canal", address: "18", status: "live" }).returning();
  const [st] = await db.insert(stylists).values({ salonId: salon.id, name: "Ama" }).returning();
  ama = st.id;
  await db.insert(stylistHours).values([2, 3, 4, 5].map((weekday) => ({ stylistId: ama, weekday, startMin: 540, endMin: 1080 })));
  const sv = await db
    .insert(services)
    .values([
      { salonId: salon.id, name: "Root colour", category: "Colour", priceCents: 11000, applyMin: 45, developMin: 35, finishMin: 40 },
      { salonId: salon.id, name: "Fringe trim", category: "Hair", priceCents: 1500, applyMin: 30 },
    ])
    .returning();
  [colour, trim] = sv.map((s) => s.id);
  await db.insert(stylistServices).values([colour, trim].map((serviceId) => ({ stylistId: ama, serviceId })));
  [maya, noor] = await db.insert(users).values([{ email: "maya@example.com", name: "Maya" }, { email: "noor@example.com", name: "Noor" }]).returning();
});

const book = (user: User, serviceId: string, start: number, date = day) =>
  createBooking(db, { salon, serviceIds: [serviceId], stylistId: ama, date, start, source: "search", user }, now);

describe("booking", () => {
  it("prices the visit on the server and asks for a deposit on long visits", async () => {
    const b = await book(maya, colour, 780);
    expect(b).toMatchObject({ totalCents: 11000, depositCents: 3000, status: "confirmed", title: "Root colour" });
    expect(toLocal(b.startsAt, salon.timezone)).toEqual({ date: day, min: 780 });
  });

  it("lets a short service use developing time but nothing that touches hands-on time", async () => {
    await book(maya, colour, 780);
    await expect(book(noor, trim, 795)).rejects.toThrow(/just took/);
    await expect(book(noor, trim, 825)).resolves.toMatchObject({ title: "Fringe trim" });
  });

  it("gives a contested time to exactly one person", async () => {
    const all = await Promise.allSettled([book(maya, trim, 600), book(noor, trim, 600), book(maya, trim, 615)]);
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.select().from(bookings)).toHaveLength(1);
  });

  it("the database itself refuses overlapping chair time", async () => {
    const at = { stylistId: ama, startsAt: new Date("2027-01-14T15:00Z"), endsAt: new Date("2027-01-14T16:00Z") };
    await db.insert(chairTime).values(at);
    await expect(db.insert(chairTime).values({ ...at, startsAt: new Date("2027-01-14T15:30Z") })).rejects.toThrow();
  });

  it("refuses times outside hours, too soon, too far ahead, or for a paused customer", async () => {
    await expect(book(maya, trim, 1065)).rejects.toThrow();
    await expect(book(maya, trim, 630, "2027-01-12")).rejects.toThrow(/booking window/);
    await expect(book(maya, trim, 600, "2027-06-10")).rejects.toThrow(/booking window/);
    await expect(book({ ...maya, paused: true }, trim, 600)).rejects.toThrow(/paused/);
  });

  it("moves a booking and frees the old time", async () => {
    const b = await book(maya, trim, 600);
    await moveBooking(db, { booking: b, salon, date: day, start: 615, stylistId: ama, by: "customer" }, now);
    await expect(book(noor, trim, 585)).resolves.toBeTruthy();
    const late = new Date("2027-01-14T10:00:00Z");
    await expect(moveBooking(db, { booking: b, salon, date: day, start: 900, stylistId: ama, by: "customer" }, late)).rejects.toThrow(/cut-off/);
  });

  it("offers a cancelled time to the waitlist, holds it, and books it on yes", async () => {
    const b = await book(maya, trim, 600);
    const [w] = await db.insert(waitlist).values({ salonId: salon.id, userId: noor.id, serviceId: trim, day, fromMin: 600, toMin: 630 }).returning();
    await cancelBooking(db, b, salon, "customer", now);
    await expect(book(maya, trim, 600)).rejects.toThrow(/just took/);
    await expect(answerOffer(db, w.id, maya, true, now)).rejects.toThrow(/run out/);
    await expect(answerOffer(db, w.id, noor, true, now)).resolves.toMatchObject({ source: "waitlist", userId: noor.id });
  });

  it("lets go of an offer nobody answered", async () => {
    const b = await book(maya, trim, 600);
    const [w] = await db.insert(waitlist).values({ salonId: salon.id, userId: noor.id, serviceId: trim, day, fromMin: 600, toMin: 630 }).returning();
    await cancelBooking(db, b, salon, "customer", now);
    const later = new Date(now.getTime() + 11 * 60000);
    await sweepHolds(db, later);
    expect((await db.select().from(waitlist).where(eq(waitlist.id, w.id)))[0].status).toBe("passed");
    expect(await db.select().from(chairTime)).toHaveLength(0);
  });
});
