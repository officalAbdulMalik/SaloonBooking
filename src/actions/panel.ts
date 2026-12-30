"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq, gt, inArray, isNull, lt, max } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { bookings, chairTime, clients, reviews, salons, services, stylistHours, stylists, stylistServices, type BookingStatus, type Salon } from "@/db/schema";
import { requireSalon } from "@/lib/auth";
import { BookingError, cancelBooking, createBooking, moveBooking, offerGaps } from "@/lib/booking";
import { CATEGORY_NAMES } from "@/lib/looks";
import { addDays, daysBetween, isDate, toInstant, toLocal } from "@/lib/time";

type State = { error?: string; ok?: string };
const text = (max: number) => z.string().trim().max(max);
const day = z.string().refine(isDate);
const money = z.coerce.number().min(0).max(100000).transform((n) => Math.round(n * 100));
const clockIn = z.string().regex(/^\d{2}:\d{2}$/).transform((s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))).pipe(z.number().max(1439));
const read = (form: FormData) => Object.fromEntries(form);
const fresh = () => revalidatePath("/", "layout");

/** Runs booking work and turns the problems a person can fix into a message on the form. */
async function said(work: () => Promise<unknown>): Promise<string | undefined> {
  try {
    await work();
  } catch (e) {
    if (e instanceof BookingError) return e.message;
    throw e;
  }
}

async function visit(form: FormData) {
  const { salon } = await requireSalon();
  const db = await getDb();
  const [booking] = await db.select().from(bookings).where(and(eq(bookings.ref, String(form.get("ref"))), eq(bookings.salonId, salon.id)));
  return { salon, db, booking };
}

const FROM: Record<string, BookingStatus[]> = { confirmed: ["pending"], arrived: ["confirmed", "pending"], done: ["arrived", "confirmed"], no_show: ["confirmed", "arrived", "done"] };

export async function setVisit(_: State, form: FormData): Promise<State> {
  const { salon, db, booking } = await visit(form);
  const to = String(form.get("to"));
  if (!booking) return { error: "That booking isn’t on your calendar." };
  if (to === "cancelled") {
    const error = await said(() => cancelBooking(db, booking, salon, "salon"));
    fresh();
    return error ? { error } : { ok: "Cancelled, and the time is open again." };
  }
  if (!Object.hasOwn(FROM, to) || !FROM[to].includes(booking.status)) return { error: "This visit has already changed. Refresh the page." };
  if (to === "no_show" && booking.startsAt > new Date()) return { error: "You can mark a no-show once their start time has passed." };
  await db.update(bookings).set({ status: to as BookingStatus }).where(and(eq(bookings.id, booking.id), eq(bookings.status, booking.status)));
  if (to === "no_show") {
    await db.delete(chairTime).where(eq(chairTime.bookingId, booking.id));
    await offerGaps(db, salon, toLocal(booking.startsAt, salon.timezone).date);
  }
  fresh();
  return { ok: "Saved." };
}

export async function moveVisit(_: State, form: FormData): Promise<State> {
  const { salon, db, booking } = await visit(form);
  const to = z.object({ date: day, start: z.coerce.number().int().min(0).max(1439), stylist: z.uuid() }).safeParse(read(form));
  if (!booking || !to.success) return { error: "Pick a new time first." };
  const error = await said(() => moveBooking(db, { booking, salon, date: to.data.date, start: to.data.start, stylistId: to.data.stylist, by: "salon" }));
  if (error) return { error };
  fresh();
  redirect(`/panel/calendar?date=${to.data.date}&sel=${booking.ref}`);
}

export async function deskBooking(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const b = z
    .object({ services: z.string().transform((s) => s.split(",")).pipe(z.array(z.uuid()).min(1).max(6)), stylist: z.uuid(), date: day, start: z.coerce.number().int().min(0).max(1439), client: z.union([z.literal(""), z.uuid()]), name: text(80), phone: text(30), note: text(500) })
    .safeParse(read(form));
  if (!b.success) return { error: "Add a service and pick a start time." };
  const v = b.data;
  if (!v.client && v.name.length < 2) return { error: "Choose a client or type a new name." };
  const now = toLocal(new Date(), salon.timezone);
  if (v.date < now.date || (v.date === now.date && v.start < now.min - 15)) return { error: "Pick a time that hasn’t passed." };
  let ref = "";
  const error = await said(async () => {
    ref = (await createBooking(await getDb(), { salon, serviceIds: v.services, stylistId: v.stylist, date: v.date, start: v.start, note: v.note, source: "desk", walkIn: { clientId: v.client || undefined, name: v.name, phone: v.phone } })).ref;
  });
  if (error) return { error };
  fresh();
  redirect(`/panel/calendar?date=${v.date}&sel=${ref}`);
}

export async function blockTime(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const b = z.object({ stylist: z.uuid(), date: day, until: z.union([z.literal(""), day]), from: clockIn, to: clockIn, reason: text(80) }).safeParse(read(form));
  if (!b.success) return { error: "Fill in who, the day and the hours." };
  const v = b.data;
  const last = v.until || v.date;
  const whole = form.get("whole") === "on";
  if (last < v.date || daysBetween(v.date, last) > 60) return { error: "The last day needs to be within two months of the first." };
  const startsAt = toInstant(v.date, whole ? 0 : v.from, salon.timezone);
  const endsAt = whole ? toInstant(addDays(last, 1), 0, salon.timezone) : toInstant(last, v.to, salon.timezone);
  if (endsAt <= startsAt) return { error: "The end needs to be after the start." };
  if (!whole && last !== v.date) return { error: "To block several days, tick whole days." };
  const db = await getDb();
  const [chair] = await db.select().from(stylists).where(and(eq(stylists.id, v.stylist), eq(stylists.salonId, salon.id)));
  if (!chair) return { error: "Choose a chair." };
  const clash = await db.select({ n: count() }).from(chairTime).where(and(eq(chairTime.stylistId, chair.id), lt(chairTime.startsAt, endsAt), gt(chairTime.endsAt, startsAt)));
  if (clash[0].n) return { error: `${chair.name} already has something in those hours. Move it first.` };
  try {
    await db.insert(chairTime).values({ stylistId: chair.id, startsAt, endsAt, reason: v.reason || "Blocked" });
  } catch {
    return { error: `${chair.name} was just booked in those hours. Move that first.` };
  }
  fresh();
  redirect(form.get("back") === "team" ? "/panel/team" : `/panel/calendar?date=${v.date}`);
}

export async function unblock(form: FormData) {
  const { salon } = await requireSalon();
  const db = await getDb();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const mine = db.select({ id: stylists.id }).from(stylists).where(eq(stylists.salonId, salon.id));
  await db.delete(chairTime).where(and(eq(chairTime.id, id.data), isNull(chairTime.bookingId), isNull(chairTime.waitlistId), inArray(chairTime.stylistId, mine)));
  fresh();
}

export async function offerNow(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const date = day.safeParse(form.get("date"));
  if (!date.success) return { error: "Pick a day." };
  if (!salon.offerWaitlist) return { error: "Waitlist offers are off. Turn them on under Online booking." };
  const n = await offerGaps(await getDb(), salon, date.data);
  fresh();
  return n ? { ok: `Offered to ${n} ${n === 1 ? "person" : "people"}.` } : { ok: "Nobody waiting fits the open time." };
}

export async function addClient(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const c = z.object({ name: text(80).min(2), phone: text(30), email: z.union([z.literal(""), text(200).email()]) }).safeParse(read(form));
  if (!c.success) return { error: "Add a name, and check the email if you typed one." };
  const [row] = await (await getDb()).insert(clients).values({ salonId: salon.id, ...c.data }).returning();
  fresh();
  redirect(`/panel/clients?id=${row.id}`);
}

export async function saveNotes(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const n = z.object({ id: z.uuid(), notes: text(4000) }).safeParse(read(form));
  if (!n.success) return { error: "That note is too long." };
  await (await getDb()).update(clients).set({ notes: n.data.notes }).where(and(eq(clients.id, n.data.id), eq(clients.salonId, salon.id)));
  fresh();
  return { ok: "Saved." };
}

const minutes = z.coerce.number().int().min(0).max(480).multipleOf(5);
export async function saveService(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const s = z.object({ id: z.union([z.literal(""), z.uuid()]), name: text(60).min(2), category: z.string().refine((c) => CATEGORY_NAMES.includes(c)), price: money, apply: minutes.min(5), develop: minutes, finish: minutes }).safeParse(read(form));
  if (!s.success) return { error: "Check the name, price and minutes. Minutes go in steps of 5." };
  const { id, name, category, price, apply, develop, finish } = s.data;
  if (apply + develop + finish > 720) return { error: "A service can be 12 hours at most." };
  const row = { name, category, priceCents: price, applyMin: apply, developMin: develop, finishMin: finish };
  const db = await getDb();
  const team = (await db.select().from(stylists).where(eq(stylists.salonId, salon.id))).map((x) => x.id);
  const does = form.getAll("does").map(String).filter((x) => team.includes(x));
  const saved = await db.transaction(async (tx) => {
    const [{ last }] = await tx.select({ last: max(services.position) }).from(services).where(eq(services.salonId, salon.id));
    const [kept] = id ? await tx.update(services).set(row).where(and(eq(services.id, id), eq(services.salonId, salon.id))).returning() : await tx.insert(services).values({ ...row, salonId: salon.id, position: (last ?? 0) + 1 }).returning();
    if (!kept) return null;
    await tx.delete(stylistServices).where(eq(stylistServices.serviceId, kept.id));
    if (does.length) await tx.insert(stylistServices).values(does.map((stylistId) => ({ stylistId, serviceId: kept.id })));
    return kept;
  });
  if (!saved) return { error: "That service isn’t on your menu." };
  fresh();
  if (!id) redirect(`/panel/services?id=${saved.id}`);
  return { ok: does.length ? "Saved." : "Saved. Nobody does it yet, so customers can’t book it." };
}

export async function removeService(form: FormData) {
  const { salon } = await requireSalon();
  const id = z.uuid().safeParse(form.get("id"));
  if (id.success) await (await getDb()).update(services).set({ active: false }).where(and(eq(services.id, id.data), eq(services.salonId, salon.id)));
  fresh();
  redirect("/panel/services");
}

export async function saveStylist(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const s = z.object({ id: z.union([z.literal(""), z.uuid()]), name: text(80).min(2), title: text(80), share: z.coerce.number().int().min(0).max(100) }).safeParse(read(form));
  if (!s.success) return { error: "Check the name and the share, which is a whole number up to 100." };
  const hours: { weekday: number; startMin: number; endMin: number }[] = [];
  for (let w = 0; w < 7; w++) {
    if (form.get(`on${w}`) !== "on") continue;
    const a = clockIn.safeParse(form.get(`from${w}`));
    const b = clockIn.safeParse(form.get(`to${w}`));
    if (!a.success || !b.success || b.data <= a.data) return { error: "Each working day needs an end that’s after its start." };
    hours.push({ weekday: w, startMin: a.data, endMin: b.data });
  }
  const db = await getDb();
  const menu = (await db.select().from(services).where(eq(services.salonId, salon.id))).map((x) => x.id);
  const does = form.getAll("does").map(String).filter((x) => menu.includes(x));
  const { id, name, title, share } = s.data;
  const row = { name, title, commissionPct: share };
  const saved = await db.transaction(async (tx) => {
    const [{ last }] = await tx.select({ last: max(stylists.position) }).from(stylists).where(eq(stylists.salonId, salon.id));
    const [kept] = id ? await tx.update(stylists).set(row).where(and(eq(stylists.id, id), eq(stylists.salonId, salon.id))).returning() : await tx.insert(stylists).values({ ...row, salonId: salon.id, position: (last ?? 0) + 1 }).returning();
    if (!kept) return null;
    await tx.delete(stylistHours).where(eq(stylistHours.stylistId, kept.id));
    if (hours.length) await tx.insert(stylistHours).values(hours.map((h) => ({ ...h, stylistId: kept.id })));
    await tx.delete(stylistServices).where(eq(stylistServices.stylistId, kept.id));
    if (does.length) await tx.insert(stylistServices).values(does.map((serviceId) => ({ serviceId, stylistId: kept.id })));
    return kept;
  });
  if (!saved) return { error: "That person isn’t on your team." };
  fresh();
  redirect("/panel/team");
}

export async function removeStylist(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "That person isn’t on your team." };
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(bookings).where(and(eq(bookings.stylistId, id.data), eq(bookings.salonId, salon.id), gt(bookings.endsAt, new Date()), inArray(bookings.status, ["pending", "confirmed", "arrived"])));
  if (n) return { error: `They still have ${n} ${n === 1 ? "visit" : "visits"} coming up. Move or cancel those first.` };
  await db.update(stylists).set({ active: false }).where(and(eq(stylists.id, id.data), eq(stylists.salonId, salon.id)));
  fresh();
  redirect("/panel/team");
}

export async function saveRules(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const r = z.object({ minNoticeMin: z.coerce.number().int().min(0).max(10080), maxAheadDays: z.coerce.number().int().min(7).max(180), cancelHours: z.coerce.number().int().min(0).max(168) }).safeParse(read(form));
  if (!r.success) return { error: "Choose one of the listed options." };
  const on = (k: string) => form.get(k) === "on";
  await (await getDb()).update(salons).set({ ...r.data, autoConfirm: on("autoConfirm"), offerWaitlist: on("offerWaitlist"), openDeveloping: on("openDeveloping"), listed: on("listed") }).where(eq(salons.id, salon.id));
  fresh();
  return { ok: "Saved." };
}

export async function savePage(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const p = z.object({ name: text(80).min(2), address: text(200).min(4), area: text(80).min(2), phone: text(30), about: text(600) }).safeParse(read(form));
  if (!p.success) return { error: "The name, address and area can’t be empty." };
  await (await getDb()).update(salons).set(p.data satisfies Partial<Salon>).where(eq(salons.id, salon.id));
  fresh();
  return { ok: "Saved." };
}

export async function reportReview(_: State, form: FormData): Promise<State> {
  const { salon } = await requireSalon();
  const r = z.object({ id: z.uuid(), reason: text(300).min(5) }).safeParse(read(form));
  if (!r.success) return { error: "Say what’s wrong with it, in a few words." };
  await (await getDb()).update(reviews).set({ status: "reported", reportReason: r.data.reason }).where(and(eq(reviews.id, r.data.id), eq(reviews.salonId, salon.id), eq(reviews.status, "live")));
  fresh();
  return { ok: "Reported. It stays up until someone has looked at it." };
}
