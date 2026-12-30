"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { contactMessages, platformSettings, reviews, salons, users, type SalonStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

type State = { error?: string; ok?: string };
const id = (form: FormData) => z.uuid().safeParse(form.get("id"));
const fresh = () => revalidatePath("/", "layout");

const NEXT: Record<string, SalonStatus[]> = { live: ["waiting", "paused", "declined"], declined: ["waiting"], paused: ["live"] };
export async function setSalon(_: State, form: FormData): Promise<State> {
  await requireAdmin();
  const salon = id(form);
  const to = String(form.get("to"));
  if (!salon.success || !Object.hasOwn(NEXT, to)) return { error: "That salon isn’t here any more." };
  const done = await (await getDb()).update(salons).set({ status: to as SalonStatus }).where(and(eq(salons.id, salon.data), inArray(salons.status, NEXT[to]))).returning();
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
  const s = z.object({ feePct: z.coerce.number().min(0).max(50), offerHoldMin: z.coerce.number().int().min(5).max(120), supportEmail: z.union([z.literal(""), z.string().trim().email().max(200)]) }).safeParse(Object.fromEntries(form));
  if (!s.success) return { error: "Check the fee (0 to 50), the minutes (5 to 120) and the email." };
  await (await getDb()).update(platformSettings).set({ ...s.data, feePct: s.data.feePct.toFixed(2) });
  fresh();
  return { ok: "Saved." };
}
