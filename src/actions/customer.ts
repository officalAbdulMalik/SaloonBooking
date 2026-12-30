"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { bookings, contactMessages, memberships, payments, reviews, salons, saved, services, stylistInvites, stylists, tips, users, waitlist, type Booking } from "@/db/schema";
import { appToken, requireUser } from "@/lib/auth";
import { answerOffer, BookingError, cancelBooking, createBooking, moveBooking } from "@/lib/booking";
import { ChatError, openChat, say } from "@/lib/chat";
import { paymentsOn } from "@/lib/env";
import { kick } from "@/lib/jobs";
import { CATEGORY_NAMES, LOOKS, REVIEW_TAGS } from "@/lib/looks";
import { HOME_TZ } from "@/lib/market";
import { canTip, dropUnpaid, settlePayment, skipDeposit, startPayment, startTip, tipsOf } from "@/lib/payments";
import { dropPhotos, keepPhoto, PhotoError, shrink } from "@/lib/photos";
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
  let made: Booking;
  try {
    made = await createBooking(db, { salon, serviceIds: v.services, stylistId: v.stylist, date: v.date, start: v.start, note: about.data.note, source: form.get("via") === "link" ? "link" : "search", user: me, deposit: paymentsOn() && salon.takesDeposits, payAll: form.get("pay") === "all" });
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  let pay = "";
  if (made.status === "unpaid")
    try {
      pay = await startPayment(db, made, salon, me, (await appToken()) ? "/app-paid" : undefined);
    } catch (e) {
      console.error("Payment page failed, booking without a deposit:", (e as Error).message);
      await skipDeposit(db, made, salon);
    }
  revalidatePath("/", "layout");
  kick();
  redirect(pay || `/bookings/${made.ref}?new=1`);
}

/** Gives up a visit that was never paid for. */
export async function dropMine(form: FormData) {
  const { db, booking, salon } = await mine(form.get("ref"));
  if (booking.status === "unpaid") await dropUnpaid(db, booking);
  revalidatePath("/", "layout");
  redirect(`/salons/${salon.slug}/book?services=${booking.serviceIds.join(",")}`);
}

/** Coming back from the payment page. Asks Stripe right away instead of waiting for its message. */
export async function checkPayment(sessionId: string) {
  const user = await requireUser("/bookings");
  const db = await getDb();
  const [own] = await db.select({ id: payments.id }).from(payments).innerJoin(bookings, eq(bookings.id, payments.bookingId)).where(and(eq(payments.sessionId, String(sessionId)), eq(bookings.userId, user.id)));
  const [thanks] = own ? [] : await db.select({ id: tips.id }).from(tips).innerJoin(bookings, eq(bookings.id, tips.bookingId)).where(and(eq(tips.sessionId, String(sessionId)), eq(bookings.userId, user.id)));
  if (!own && !thanks) return;
  await settlePayment(db, sessionId).catch((e) => console.error("Payment check failed:", (e as Error).message));
  kick();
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
  kick();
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
  kick();
  redirect(`/bookings/${booking.ref}`);
}

export async function review(_: FormState, form: FormData): Promise<FormState> {
  const { db, user, booking, salon } = await mine(form.get("ref"));
  const r = z.object({ rating: z.coerce.number().int().min(1).max(5), body: text(1000) }).safeParse(Object.fromEntries(form));
  if (!r.success) return { error: "Choose how many stars first." };
  if (booking.status !== "done") return { error: "You can review a visit once it’s finished." };
  const tags = form.getAll("tags").map(String).filter((t) => REVIEW_TAGS.includes(t));
  const tip = tipOn(form);
  if (tip === null) return { error: TIP_RANGE };
  const file = form.get("photo");
  try {
    const picture = file instanceof File && file.size ? await shrink(file) : null;
    await db.transaction(async (tx) => {
      const [kept] = await tx.insert(reviews).values({ bookingId: booking.id, salonId: booking.salonId, userId: user.id, tags, ...r.data }).onConflictDoNothing().returning();
      if (kept && picture) await tx.update(reviews).set({ photo: await keepPhoto(tx, { userId: user.id }, picture) }).where(eq(reviews.id, kept.id));
    });
  } catch (e) {
    if (e instanceof PhotoError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  const pay = tip ? await openTip(db, booking, salon, user, tip) : "";
  if (pay) redirect(pay);
  return { ok: tip ? "Your review is up, but we couldn’t open the tip page. Nothing was taken. Try the tip again from your booking." : "Thank you. Your review is on the salon’s page." };
}

const TIP_RANGE = "A tip can be between $1 and $200.";
/** The tip on a form, in cents. Zero when there isn't one, null when the amount makes no sense. */
function tipOn(form: FormData) {
  const asked = String(form.get("tip") ?? "").trim() || "0";
  const dollars = Number(asked === "other" ? form.get("tipOther") || NaN : asked);
  if (dollars === 0) return 0;
  return dollars >= 1 && dollars <= 200 ? Math.round(dollars * 100) : null;
}

/** The payment page for a tip, or nothing when the salon can't take one or Stripe is down. */
async function openTip(db: Awaited<ReturnType<typeof getDb>>, booking: Booking, salon: typeof salons.$inferSelect, user: typeof users.$inferSelect, cents: number) {
  if (!canTip(booking, salon, (await tipsOf(db, [booking.id])).get(booking.id) ?? 0)) return null;
  return startTip(db, booking, salon, user, cents, (await appToken()) ? "/app-paid" : undefined).catch((e) => {
    console.error("Tip page failed:", (e as Error).message);
    return null;
  });
}

/** A tip on its own, for someone who has already left a review or doesn't want to. */
export async function leaveTip(_: FormState, form: FormData): Promise<FormState> {
  const { db, user, booking, salon } = await mine(form.get("ref"));
  const tip = tipOn(form);
  if (!tip) return { error: TIP_RANGE };
  const pay = await openTip(db, booking, salon, user, tip);
  revalidatePath("/", "layout");
  if (pay) redirect(pay);
  return { error: "We couldn’t open the tip page, so nothing was taken. Try again in a few minutes." };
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
  return { ok: "You’re on the list. If a piece opens up, you’ll hear from us, and it appears in My bookings." };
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
  kick();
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
  await (await getDb()).update(users).set({ prefs: { reminders: on("reminders"), waitlist: on("waitlist"), trim: on("trim") } }).where(eq(users.id, user.id));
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

export async function startChat(form: FormData) {
  const slug = text(80).parse(String(form.get("salon")));
  const user = await requireUser(`/salons/${encodeURIComponent(slug)}`);
  const db = await getDb();
  const [salon] = await db.select().from(salons).where(and(eq(salons.slug, slug), eq(salons.status, "live")));
  if (!salon) redirect("/messages");
  redirect(`/messages/${await openChat(db, salon.id, user.id)}`);
}

export async function sendMessage(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser("/messages");
  const m = z.object({ id: z.uuid(), body: text(2000) }).safeParse(Object.fromEntries(form));
  const file = form.get("photo");
  const picture = file instanceof File && file.size > 0;
  if (!m.success || (!m.data.body && !picture)) return { error: "Write something first." };
  try {
    await say(await getDb(), m.data.id, { userId: user.id }, m.data.body, picture ? await shrink(file, 1200) : null);
  } catch (e) {
    if (e instanceof ChatError || e instanceof PhotoError) return { error: e.message };
    throw e;
  }
  kick();
  revalidatePath("/messages", "layout");
  return { ok: "Sent." };
}

export async function savePhoto(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const db = await getDb();
  try {
    const bytes = form.get("remove") ? null : await shrink(form.get("photo"), 400);
    await db.transaction(async (tx) => {
      const photo = bytes && (await keepPhoto(tx, { userId: user.id }, bytes));
      await tx.update(users).set({ photo }).where(eq(users.id, user.id));
      await dropPhotos(tx, { userId: user.id }, [user.photo]);
    });
  } catch (e) {
    if (e instanceof PhotoError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

/** A stylist saying yes or no to a salon that asked them to join. The invitation has to match the email they signed in with. */
export async function answerInvite(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser("/invite");
  const id = z.uuid().safeParse(form.get("id"));
  const db = await getDb();
  const [invite] = id.success ? await db.select().from(stylistInvites).where(and(eq(stylistInvites.stylistId, id.data), eq(stylistInvites.email, user.email))) : [];
  if (!invite) return { error: "That invitation isn’t open any more. Ask the salon to send a new one." };
  const yes = form.get("join") === "yes";
  if (yes && (await db.select().from(memberships).where(eq(memberships.userId, user.id))).length) return { error: "This email already belongs to a salon. Ask them to invite another address." };
  await db.transaction(async (tx) => {
    const gone = await tx.delete(stylistInvites).where(and(eq(stylistInvites.stylistId, invite.stylistId), eq(stylistInvites.email, user.email))).returning();
    if (!yes || !gone.length) return;
    await tx.insert(memberships).values({ userId: user.id, salonId: invite.salonId, role: "stylist", stylistId: invite.stylistId });
    const [chair] = await tx.select().from(stylists).where(eq(stylists.id, invite.stylistId));
    if (!user.name) await tx.update(users).set({ name: chair.name }).where(eq(users.id, user.id));
  });
  revalidatePath("/", "layout");
  redirect(yes ? "/panel" : "/find");
}
