"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { bookings, contactMessages, memberships, reviews, salons, saved, services, users, waitlist } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { answerOffer, BookingError, cancelBooking, createBooking, moveBooking } from "@/lib/booking";
import { CATEGORY_NAMES, LOOKS, REVIEW_TAGS } from "@/lib/looks";
import { HOME_TZ } from "@/lib/market";
import { addDays, isDate, today } from "@/lib/time";

export type FormState = { error?: string; ok?: string };
const text = (max: number) => z.string().trim().max(max);
const day = z.string().refine(isDate);
const minute = z.coerce.number().int().min(0).max(1440);

export async function toggleSaved(kind: "salon" | "look", key: string) {
  const user = await requireUser(kind === "salon" ? `/salons/${encodeURIComponent(String(key))}` : `/looks/${encodeURIComponent(String(key))}`);
  const db = await getDb();
  const ok = kind === "look" ? LOOKS.some((l) => l.key === key) : kind === "salon" && (await db.select().from(salons).where(eq(salons.slug, String(key)))).length > 0;
  if (!ok) return;
  const gone = await db.delete(saved).where(and(eq(saved.userId, user.id), eq(saved.kind, kind), eq(saved.key, key))).returning();
  if (!gone.length) await db.insert(saved).values({ userId: user.id, kind, key }).onConflictDoNothing();
  revalidatePath("/", "layout");
}

const Visit = z.object({ salon: text(80), services: z.string().transform((s) => s.split(",")).pipe(z.array(z.uuid()).min(1).max(6)), stylist: z.uuid(), date: day, start: minute });

export async function book(_: FormState, form: FormData): Promise<FormState> {
  const visit = Visit.safeParse(Object.fromEntries(form));
  if (!visit.success) return { error: "Pick a start time first." };
  const v = visit.data;
  const user = await requireUser(`/salons/${v.salon}/book?services=${v.services.join(",")}&date=${v.date}&start=${v.start}&stylist=${v.stylist}`);
  const about = z.object({ name: text(80).min(2), phone: text(30), note: text(500) }).safeParse(Object.fromEntries(form));
  if (!about.success) return { error: "Tell the salon your name, so they know who to expect." };
  const db = await getDb();
  const [salon] = await db.select().from(salons).where(eq(salons.slug, v.salon));
  if (!salon) return { error: "That salon isn’t on SaloonBooking any more." };
  const [me] = await db.update(users).set({ name: about.data.name, phone: about.data.phone }).where(eq(users.id, user.id)).returning();
  let ref: string;
  try {
    ref = (await createBooking(db, { salon, serviceIds: v.services, stylistId: v.stylist, date: v.date, start: v.start, note: about.data.note, source: form.get("via") === "link" ? "link" : "search", user: me })).ref;
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`/bookings/${ref}?new=1`);
}

async function mine(ref: unknown) {
  const user = await requireUser("/bookings");
  const db = await getDb();
  const [row] = await db
    .select({ booking: bookings, salon: salons })
    .from(bookings)
    .innerJoin(salons, eq(salons.id, bookings.salonId))
    .where(and(eq(bookings.ref, String(ref)), eq(bookings.userId, user.id)));
  if (!row) redirect("/bookings");
  return { db, user, ...row };
}

export async function cancelMine(_: FormState, form: FormData): Promise<FormState> {
  const { db, booking, salon } = await mine(form.get("ref"));
  try {
    await cancelBooking(db, booking, salon, "customer");
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  redirect("/bookings");
}

export async function moveMine(_: FormState, form: FormData): Promise<FormState> {
  const { db, booking, salon } = await mine(form.get("ref"));
  const to = z.object({ date: day, start: minute }).safeParse(Object.fromEntries(form));
  if (!to.success) return { error: "Pick a new time first." };
  try {
    await moveBooking(db, { booking, salon, ...to.data, stylistId: booking.stylistId, by: "customer" });
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`/bookings/${booking.ref}`);
}

export async function review(_: FormState, form: FormData): Promise<FormState> {
  const { db, user, booking } = await mine(form.get("ref"));
  const r = z.object({ rating: z.coerce.number().int().min(1).max(5), body: text(1000) }).safeParse(Object.fromEntries(form));
  if (!r.success) return { error: "Choose how many stars first." };
  if (booking.status !== "done") return { error: "You can review a visit once it’s finished." };
  const tags = form.getAll("tags").map(String).filter((t) => REVIEW_TAGS.includes(t));
  await db.insert(reviews).values({ bookingId: booking.id, salonId: booking.salonId, userId: user.id, tags, ...r.data }).onConflictDoNothing();
  revalidatePath("/", "layout");
  return { ok: "Thank you. Your review is on the salon’s page." };
}

export async function joinWaitlist(_: FormState, form: FormData): Promise<FormState> {
  const w = z.object({ salon: text(80), service: z.uuid(), date: day, from: minute, to: minute }).safeParse(Object.fromEntries(form));
  if (!w.success || w.data.to <= w.data.from) return { error: "Choose the hours you could make." };
  const { salon: slug, service, date, from, to } = w.data;
  const user = await requireUser(`/salons/${slug}/book?services=${service}&date=${date}`);
  const db = await getDb();
  const [row] = await db
    .select({ salon: salons })
    .from(services)
    .innerJoin(salons, eq(salons.id, services.salonId))
    .where(and(eq(services.id, service), eq(salons.slug, slug), eq(salons.status, "live"), eq(services.active, true)));
  if (!row || date < today(row.salon.timezone) || date > addDays(today(row.salon.timezone), row.salon.maxAheadDays)) return { error: "That day isn’t open for booking." };
  const already = await db.select().from(waitlist).where(and(eq(waitlist.userId, user.id), eq(waitlist.serviceId, service), eq(waitlist.day, date), inArray(waitlist.status, ["waiting", "offered"])));
  if (already.length) return { ok: "You’re already on this list. It’s in My bookings." };
  await db.insert(waitlist).values({ salonId: row.salon.id, userId: user.id, serviceId: service, day: date, fromMin: from, toMin: to });
  revalidatePath("/bookings");
  return { ok: "You’re on the list. If a piece opens up, it appears in My bookings." };
}

export async function leaveWaitlist(form: FormData) {
  const user = await requireUser("/bookings");
  const id = z.uuid().safeParse(form.get("id"));
  if (id.success) await (await getDb()).update(waitlist).set({ status: "left" }).where(and(eq(waitlist.id, id.data), eq(waitlist.userId, user.id), eq(waitlist.status, "waiting")));
  revalidatePath("/bookings");
}

export async function answer(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser("/bookings");
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "That offer has run out." };
  let ref: string | undefined;
  try {
    ref = (await answerOffer(await getDb(), id.data, user, form.get("take") === "yes"))?.ref;
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(ref ? `/bookings/${ref}?new=1` : "/bookings");
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const f = z.object({ name: text(80).min(2), phone: text(30), area: text(80) }).safeParse(Object.fromEntries(form));
  if (!f.success) return { error: "Your name needs at least two letters." };
  await (await getDb()).update(users).set(f.data).where(eq(users.id, user.id));
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

export async function saveHair(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const hair = z.object({ type: text(80), lastColour: text(80), patchTest: text(80), allergies: text(200), chair: text(80) }).safeParse(Object.fromEntries(form));
  if (!hair.success) return { error: "One of those notes is too long." };
  await (await getDb()).update(users).set({ hair: hair.data }).where(eq(users.id, user.id));
  revalidatePath("/you");
  return { ok: "Saved." };
}

export async function savePrefs(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const on = (k: string) => form.get(k) === "on";
  await (await getDb()).update(users).set({ prefs: { reminders: on("reminders"), waitlist: on("waitlist"), trim: on("trim"), offers: on("offers") } }).where(eq(users.id, user.id));
  revalidatePath("/you");
  return { ok: "Saved." };
}

export async function contact(_: FormState, form: FormData): Promise<FormState> {
  if (form.get("website")) return { ok: "Thanks. We’ll write back by email." }; // hidden field only bots fill in
  const m = z.object({ name: text(80).min(2), email: text(200).email(), bookingRef: text(20), body: text(3000).min(5) }).safeParse(Object.fromEntries(form));
  if (!m.success) return { error: "Add your name, your email and what happened." };
  await (await getDb()).insert(contactMessages).values(m.data);
  return { ok: "Thanks. We’ll write back by email." };
}

export async function listSalon(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser("/list-your-salon");
  const f = z.object({ name: text(80).min(2), yourName: text(80).min(2), address: text(200).min(4), area: text(80).min(2), phone: text(30), about: text(600), timezone: z.string().refine((t) => Intl.supportedValuesOf("timeZone").includes(t)).catch(HOME_TZ) }).safeParse(Object.fromEntries(form));
  const categories = form.getAll("categories").map(String).filter((c) => CATEGORY_NAMES.includes(c));
  if (!f.success) return { error: "Fill in the salon’s name, your name, the address and the area." };
  if (!categories.length) return { error: "Tick at least one thing you do." };
  const db = await getDb();
  if ((await db.select().from(memberships).where(eq(memberships.userId, user.id))).length) redirect("/panel");
  const { yourName, ...d } = f.data;
  const base = d.name.toLowerCase().normalize("NFKD").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "salon";
  await db.transaction(async (tx) => {
    let salon;
    for (let i = 1; !salon; i++) [salon] = await tx.insert(salons).values({ ...d, categories, slug: i === 1 ? base : `${base}-${i}` }).onConflictDoNothing().returning();
    await tx.insert(memberships).values({ userId: user.id, salonId: salon.id, role: "owner" });
    if (!user.name) await tx.update(users).set({ name: yourName }).where(eq(users.id, user.id));
  });
  redirect("/panel");
}
