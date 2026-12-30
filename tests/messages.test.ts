import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { generateKeyPair, SignJWT, UnsecuredJWT } from "jose";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { connect, migrate, type Db } from "@/db";
import { bookings, chairTime, clients, conversations, memberships, outbox, payments, reviews, salons, services, stylistHours, stylists, stylistServices, tips, users, waitlist, type Salon, type User } from "@/db/schema";
import { cancelBooking, createBooking, keepDeposit, moveBooking, sweepHolds } from "@/lib/booking";
import { cannotErase, eraseUser } from "@/lib/erase";
import { chats, openChat, readChat, say } from "@/lib/chat";
import { whoIs } from "@/lib/firebase";
import { html } from "@/lib/mail";
import { flushOutbox, nudgeTrims, remind } from "@/lib/notices";
import { canTip, checkOpenPayments, heldOf, returnedOf, sendRefunds, settlePayment, skipDeposit, startPayment, startTip, tipsOf } from "@/lib/payments";
import { signedByStripe } from "@/lib/stripe";

let raw: Awaited<ReturnType<typeof connect>>;
let db: Db;
let salon: Salon, maya: User, noor: User, chair: string, colour: string;
const now = new Date("2027-01-12T15:00:00Z"); // Tuesday, 10:00 in New York
const day = "2027-01-14";
const HOUR = 36e5;

beforeAll(async () => {
  raw = await connect({});
  db = raw.db;
  await migrate(raw);
});
afterAll(() => raw.close());
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

beforeEach(async () => {
  await raw.exec("TRUNCATE users, salons, outbox CASCADE");
  [salon] = await db.insert(salons).values({ slug: "s", name: "Copper & Comb", area: "Canal", address: "18", status: "live", takesDeposits: true, stripeAccount: "acct_1" }).returning();
  const prefs = { reminders: true, waitlist: true, trim: true };
  let ama: User;
  [maya, noor, ama] = await db.insert(users).values([{ email: "maya@example.com", name: "Maya", prefs }, { email: "noor@example.com", name: "Noor", prefs }, { email: "ama@example.com", name: "Ama" }]).returning();
  await db.insert(memberships).values({ userId: ama.id, salonId: salon.id, role: "owner" });
  [{ id: chair }] = await db.insert(stylists).values({ salonId: salon.id, name: "Ama" }).returning();
  await db.insert(stylistHours).values([2, 3, 4, 5].map((weekday) => ({ stylistId: chair, weekday, startMin: 540, endMin: 1080 })));
  [{ id: colour }] = await db.insert(services).values({ salonId: salon.id, name: "Root colour", category: "Colour", priceCents: 11000, applyMin: 120 }).returning();
  await db.insert(stylistServices).values({ stylistId: chair, serviceId: colour });
});

const book = (user = maya, start = 600, deposit = false, date = day) => createBooking(db, { salon, serviceIds: [colour], stylistId: chair, date, start, source: "search", user, deposit }, now);
const mail = async () => (await db.select().from(outbox).orderBy(outbox.createdAt)).map((m) => `${m.email}: ${m.subject}`);
const statusOf = async (id: string) => (await db.select().from(bookings).where(eq(bookings.id, id)))[0].status;

/** A pretend Stripe holding one payment page. */
function stripe() {
  const page = { id: "cs_1", url: "https://pay.example/cs_1", status: "open", payment_status: "unpaid", payment_intent: null as string | null, amount_total: 3000 };
  const calls: string[] = [];
  let down = false;
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push(`${init.method} ${new URL(url).pathname} ${init.body ?? ""}`);
    if (down) return new Response("{}", { status: 500 });
    return Response.json(url.includes("/refunds") ? { id: "re_1", status: "succeeded" } : page);
  });
  return { page, calls, pay: () => Object.assign(page, { status: "complete", payment_status: "paid", payment_intent: "pi_1" }), break: (x = true) => { down = x; } };
}

it("tells the customer and the owner about a booking, a move and a cancellation", async () => {
  const b = await book();
  await moveBooking(db, { booking: b, salon, date: day, start: 720, stylistId: chair, by: "customer" }, now);
  const [moved] = await db.select().from(bookings);
  await cancelBooking(db, moved, salon, "salon", now);
  expect(await mail()).toEqual([
    "maya@example.com: You’re booked: Thursday 14 January at 10:00 am", "ama@example.com: Maya booked Thursday 14 January at 10:00 am",
    "maya@example.com: Your visit is now Thursday 14 January at 12:00 pm", "ama@example.com: Maya moved to Thursday 14 January at 12:00 pm",
    "maya@example.com: Cancelled: Thursday 14 January at 12:00 pm",
  ]);
});

it("reminds once, the day before, and only people who want it", async () => {
  await book();
  await book(noor, 780);
  await db.update(users).set({ prefs: { reminders: false } }).where(eq(users.id, noor.id));
  await db.update(bookings).set({ createdAt: now });
  await db.delete(outbox);
  await remind(db, now);
  expect(await mail()).toEqual([]);
  for (let i = 0; i < 2; i++) await remind(db, new Date(now.getTime() + 30 * HOUR));
  expect(await mail()).toEqual(["maya@example.com: Coming up: Thursday 14 January at 10:00 am"]);
});

it("nudges about a trim once, six weeks on, unless something else is booked", async () => {
  const [b] = [await book()];
  await db.update(bookings).set({ status: "done" });
  await db.delete(outbox);
  const later = new Date(b.startsAt.getTime() + 6.5 * 7 * 24 * HOUR);
  for (let i = 0; i < 2; i++) await nudgeTrims(db, later);
  expect(await mail()).toEqual(["maya@example.com: Six weeks since Copper & Comb"]);
});

it("emails a waitlist offer", async () => {
  const b = await book();
  await db.insert(waitlist).values({ salonId: salon.id, userId: noor.id, serviceId: colour, day, fromMin: 600, toMin: 720 });
  await cancelBooking(db, b, salon, "customer", now);
  expect((await mail()).at(-1)).toBe("noor@example.com: A time just opened: Thursday 14 January at 10:00 am");
});

it("sends each email once, tries again after a failure, and stays quiet with no email service", async () => {
  await book();
  expect(await flushOutbox(db)).toBe(0);
  expect((await db.select().from(outbox)).every((m) => m.status === "skipped")).toBe(true);
  await db.update(outbox).set({ status: "queued" });
  vi.stubEnv("RESEND_API_KEY", "re_x");
  vi.stubEnv("EMAIL_FROM", "x@example.com");
  let ok = false;
  const sent: string[] = [];
  vi.stubGlobal("fetch", async (_: string, i: RequestInit) => { if (ok) sent.push(JSON.parse(String(i.body)).to); return new Response("{}", { status: ok ? 200 : 500 }); });
  const start = new Date(Date.now() + 1000);
  expect(await flushOutbox(db, start)).toBe(0);
  ok = true;
  expect(await flushOutbox(db, start)).toBe(0); // too soon to try again
  const later = new Date(start.getTime() + 5 * 60000);
  const both = await Promise.all([flushOutbox(db, later), flushOutbox(db, later)]);
  expect(both[0] + both[1]).toBe(2);
  expect(sent.sort()).toEqual(["ama@example.com", "maya@example.com"]);
});

it("keeps names and notes from becoming markup in emails", () => {
  expect(html({ body: `<img src=x onerror="1">`, link: `https://a.example/"x` })).not.toMatch(/<img|"x"/);
});

it("holds the time while a deposit is paid, then confirms and says so once", async () => {
  const s = stripe();
  const b = await book(maya, 600, true);
  expect(b).toMatchObject({ status: "unpaid", depositCents: 3000 });
  expect(await mail()).toEqual([]);
  await expect(book(noor, 600)).rejects.toThrow(/just took/);
  expect(await startPayment(db, b, salon, maya)).toBe(s.page.url);
  expect(decodeURIComponent(s.calls[0])).toMatch(/unit_amount\]=3000.*\[destination\]=acct_1/);
  await settlePayment(db, "cs_1");
  expect(await statusOf(b.id)).toBe("unpaid");
  s.pay();
  await Promise.all([settlePayment(db, "cs_1"), settlePayment(db, "cs_1")]);
  expect(await statusOf(b.id)).toBe("confirmed");
  expect(await mail()).toHaveLength(2);
});

it("lets go of an unpaid time, and returns money that arrives too late", async () => {
  const s = stripe();
  const b = await book(maya, 600, true);
  await startPayment(db, b, salon, maya);
  await sweepHolds(db, new Date(now.getTime() + 36 * 60000));
  expect(await statusOf(b.id)).toBe("cancelled");
  expect(await db.select().from(chairTime)).toHaveLength(0);
  s.pay();
  await checkOpenPayments(db, new Date(Date.now() + HOUR));
  s.break();
  await sendRefunds(db);
  expect((await db.select().from(payments))[0].status).toBe("refund_due");
  s.break(false);
  await sendRefunds(db);
  await sendRefunds(db);
  expect((await db.select().from(payments))[0].status).toBe("refunded");
  expect(s.calls.filter((c) => c.includes("/refunds"))).toHaveLength(2);
});

it("refunds a deposit in time or when the salon cancels, and keeps it after the cut-off", async () => {
  const s = stripe();
  s.pay();
  const go = async (by: "customer" | "salon", at: Date) => {
    await raw.exec("TRUNCATE bookings, outbox CASCADE");
    const b = await book(maya, 600, true);
    await startPayment(db, b, salon, maya);
    await settlePayment(db, "cs_1");
    const [paid] = await db.select().from(bookings);
    await cancelBooking(db, paid, salon, by, at);
    const last = (await db.select().from(outbox)).find((m) => m.subject.startsWith("Cancelled"))!;
    return [(await db.select().from(payments))[0].status, /on its way back/.test(last.body), /they keep the \$30/.test(last.body)];
  };
  const late = new Date("2027-01-14T10:00:00Z");
  expect(await go("customer", now)).toEqual(["refund_due", true, false]);
  expect(await go("customer", late)).toEqual(["paid", false, true]);
  expect(await go("salon", late)).toEqual(["refund_due", true, false]);
});

it("returns everything above the deposit when somebody who paid in full cancels late or doesn’t come", async () => {
  const s = stripe();
  s.pay();
  const paidUp = async () => {
    await raw.exec("TRUNCATE bookings, outbox CASCADE");
    const b = await createBooking(db, { salon, serviceIds: [colour], stylistId: chair, date: day, start: 600, source: "search", user: maya, deposit: true, payAll: true }, now);
    expect(b.depositCents).toBe(11000);
    await startPayment(db, b, salon, maya);
    await settlePayment(db, "cs_1");
    return (await db.select().from(bookings))[0];
  };
  const money = async () => { const [p] = await db.select().from(payments); return [p.status, heldOf(p), returnedOf(p)]; };
  await cancelBooking(db, await paidUp(), salon, "customer", new Date("2027-01-14T10:00:00Z"));
  expect(await money()).toEqual(["refund_due", 3000, 8000]);
  const said = (await db.select().from(outbox)).find((m) => m.subject.startsWith("Cancelled"))!.body;
  expect(said).toMatch(/they keep the \$30 deposit/);
  expect(said).toMatch(/\$80 is on its way back/);
  await sendRefunds(db);
  expect(s.calls.at(-1)).toMatch(/refunds .*amount=8000/);
  expect(await money()).toEqual(["refunded", 3000, 8000]);

  const missed = await paidUp();
  await db.transaction((tx) => keepDeposit(tx, missed.id));
  expect(await money()).toEqual(["refund_due", 3000, 8000]);
  await cancelBooking(db, await paidUp(), salon, "customer", now);
  expect(await money()).toEqual(["refund_due", 0, 11000]);
});

it("takes one tip for a finished visit, and none before it", async () => {
  const s = stripe();
  const b = await book();
  expect(canTip(b, salon, 0)).toBe(false);
  const done = { ...b, status: "done" as const };
  expect(canTip(done, salon, 0)).toBe(true);
  expect(canTip(done, { ...salon, takesDeposits: false }, 0)).toBe(false);
  expect(await startTip(db, done, salon, maya, 500)).toBe(s.page.url);
  expect(decodeURIComponent(s.calls[0]).replaceAll("+", " ")).toMatch(/Tip for Ama at Copper & Comb.*unit_amount\]=500.*\[destination\]=acct_1/);
  await settlePayment(db, "cs_1");
  expect((await tipsOf(db, [b.id])).size).toBe(0);
  s.pay();
  await checkOpenPayments(db, new Date(Date.now() + HOUR));
  expect((await tipsOf(db, [b.id])).get(b.id)).toBe(500);
  expect(await startTip(db, done, salon, maya, 300)).toBeNull();
  expect(await db.select().from(tips)).toHaveLength(1);
});

it("books without a deposit when the payment page can’t be opened", async () => {
  stripe().break();
  const b = await book(maya, 600, true);
  await expect(startPayment(db, b, salon, maya)).rejects.toThrow();
  await skipDeposit(db, b, salon);
  expect(await statusOf(b.id)).toBe("confirmed");
});

it("believes only fresh, correctly signed messages from Stripe", () => {
  const t = Math.floor(now.getTime() / 1000);
  const v1 = createHmac("sha256", "shh").update(`${t}.{}`).digest("hex");
  const ok = (h: string | null, body = "{}", at = now.getTime()) => signedByStripe(body, h, "shh", at);
  expect(ok(`t=${t},v1=${v1}`)).toBe(true);
  expect([ok(null), ok(`t=${t},v1=00`), ok(`t=${t},v1=${v1}`, "{ }"), ok(`t=${t},v1=${v1}`, "{}", now.getTime() + HOUR)]).toEqual([false, false, false, false]);
});

it("believes only sign-ins Firebase signed for this project, with a confirmed address", async () => {
  vi.stubEnv("FIREBASE_PROJECT_ID", "mine");
  vi.stubEnv("FIREBASE_API_KEY", "k");
  const [ours, theirs] = await Promise.all([generateKeyPair("RS256"), generateKeyPair("RS256")]);
  const sec = Math.floor(Date.now() / 1000);
  const good = { iss: "https://securetoken.google.com/mine", aud: "mine", sub: "u1", iat: sec, auth_time: sec, exp: sec + 60, email: "A@Example.com", email_verified: true, name: "Ann" };
  const ask = async (change: object = {}, key = ours.privateKey) => whoIs(await new SignJWT({ ...good, ...change }).setProtectedHeader({ alg: "RS256" }).sign(key), async () => ours.publicKey);
  expect(await ask()).toEqual({ email: "a@example.com", name: "Ann" });
  expect(await ask({ email_verified: false })).toEqual({ unverified: true });
  for (const bad of [{ aud: "other" }, { iss: "https://securetoken.google.com/other" }, { exp: sec - 1 }, { sub: "" }, { email: undefined }, { auth_time: sec + 999 }]) expect(await ask(bad)).toBeNull();
  expect(await ask({}, theirs.privateKey)).toBeNull();
  // An unsigned token only works beside the emulator, and never on a real site.
  const bare = new UnsecuredJWT(good).encode();
  expect(await whoIs(bare)).toBeNull();
  vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:1");
  expect(await whoIs(bare)).not.toBeNull();
  vi.stubEnv("NODE_ENV", "production");
  expect(await whoIs(bare)).toBeNull();
});

it("keeps a conversation private, counts what is unread, and emails once until it is read", async () => {
  const id = await openChat(db, salon.id, maya.id);
  expect(await openChat(db, salon.id, maya.id)).toBe(id);
  await expect(say(db, id, { userId: noor.id }, "hi")).rejects.toThrow();
  expect(await readChat(db, id, { userId: noor.id })).toBeNull();
  await say(db, id, { userId: maya.id }, "one");
  await say(db, id, { userId: maya.id }, "two");
  expect(await mail()).toEqual(["ama@example.com: New message from Maya"]);
  expect((await chats(db, { salonId: salon.id }))[0]).toMatchObject({ unread: 2, last: "two" });
  await readChat(db, id, { salonId: salon.id });
  expect((await chats(db, { salonId: salon.id }))[0].unread).toBe(0);
  await say(db, id, { userId: maya.id }, "three");
  expect(await mail()).toHaveLength(2);
});

it("deletes a person but leaves the salon its visit, with nobody’s name on it", async () => {
  const visit = await book();
  expect(await cannotErase(db, maya, now)).toContain("still have a visit booked");
  await db.update(bookings).set({ status: "done", note: "Allergic to PPD" }).where(eq(bookings.id, visit.id));
  await db.insert(reviews).values({ bookingId: visit.id, salonId: salon.id, userId: maya.id, rating: 5, body: "Maya was here" });
  await openChat(db, salon.id, maya.id);
  expect(await cannotErase(db, maya, now)).toBeNull();
  const [ama] = await db.select().from(users).where(eq(users.email, "ama@example.com"));
  expect(await cannotErase(db, ama, now)).toContain("You run Copper & Comb");

  await eraseUser(db, maya);
  expect(await db.select().from(users).where(eq(users.id, maya.id))).toEqual([]);
  expect((await db.select().from(bookings))[0]).toMatchObject({ userId: null, note: "", totalCents: 11000, status: "done" });
  expect((await db.select().from(clients))[0]).toMatchObject({ userId: null, name: "Deleted customer", phone: "", email: "", notes: "" });
  expect(await db.select().from(reviews)).toEqual([]);
  expect(await db.select().from(conversations)).toEqual([]);
  expect((await mail()).filter((m) => m.startsWith("maya@"))).toEqual([]);
  expect(await db.select().from(users).where(eq(users.id, noor.id))).toHaveLength(1);
});
