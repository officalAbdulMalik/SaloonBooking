"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { contactMessages, platformSettings, reviews, salons, users, type SalonStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { kick } from "@/lib/jobs";
import { enqueue, ownersOf } from "@/lib/notices";

type State = { error?: string; ok?: string };
const id = (form: FormData) => z.uuid().safeParse(form.get("id"));
const fresh = () => {
  revalidatePath("/", "layout");
  kick();
};

const NEXT: Record<string, SalonStatus[]> = { live: ["waiting", "paused", "declined"], declined: ["waiting"], paused: ["live"] };
export async function setSalon(_: State, form: FormData): Promise<State> {
  await requireAdmin();
  const salon = id(form);
  const to = String(form.get("to"));
  if (!salon.success || !Object.hasOwn(NEXT, to)) return { error: "That salon isn’t here any more." };
  const db = await getDb();
  const done = await db.update(salons).set({ status: to as SalonStatus }).where(and(eq(salons.id, salon.data), inArray(salons.status, NEXT[to]))).returning();
  // Only the first approval is news.
  if (done.length && to === "live")
    for (const email of await ownersOf(db, salon.data))
      await enqueue(db, { key: `live:${salon.data}:${email}`, to: email, subject: `${done[0].name} is live`, body: `Your page is open and people nearby can book you.\n\nPut your booking link in your bio or on your website. It’s under Online booking in your panel.`, path: "/panel/settings", label: "Get your link" });
  fresh();
  return done.length ? { ok: "Saved." } : { error: "This salon has already changed. Refresh the page." };
}

export async function setCustomer(_: State, form: FormData): Promise<State> {
  await requireAdmin();
  const who = id(form);
  if (!who.success) return { error: "That account isn’t here any more." };
  const paused = form.get("to") === "paused";
  await (await getDb()).update(users).set({ paused }).where(and(eq(users.id, who.data), ne(users.role, "admin")));
  fresh();
  return { ok: paused ? "Paused. They can still see their bookings but can’t make new ones." : "Open again." };
}

export async function settleReview(_: State, form: FormData): Promise<State> {
  await requireAdmin();
  const review = id(form);
  if (!review.success) return { error: "That review isn’t here any more." };
  await (await getDb()).update(reviews).set({ status: form.get("to") === "removed" ? "removed" : "live" }).where(eq(reviews.id, review.data));
  fresh();
  return { ok: "Saved." };
}

export async function answered(form: FormData) {
  await requireAdmin();
  const m = id(form);
  if (m.success) await (await getDb()).update(contactMessages).set({ answered: form.get("to") === "yes" }).where(eq(contactMessages.id, m.data));
  fresh();
}

export async function saveSettings(_: State, form: FormData): Promise<State> {
  await requireAdmin();
  const price = z.union([z.literal("").transform(() => null), z.coerce.number().min(0).max(10000).transform((n) => Math.round(n * 100))]);
  const s = z.object({ soloPriceCents: price, salonPriceCents: price, companyName: z.string().trim().max(120), companyAddress: z.string().trim().max(300), feePct: z.coerce.number().min(0).max(50), offerHoldMin: z.coerce.number().int().min(5).max(120), supportEmail: z.union([z.literal(""), z.string().trim().email().max(200)]) }).safeParse(Object.fromEntries(form));
  if (!s.success) return { error: "Check the fee (0 to 50), the minutes (5 to 120), the prices and the email." };
  await (await getDb()).update(platformSettings).set({ ...s.data, feePct: s.data.feePct.toFixed(2) });
  fresh();
  return { ok: "Saved." };
}
