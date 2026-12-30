"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { decodeJwt } from "jose";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { DEMO_EMAILS, endSession, homeFor, requireUser, safeNext, startSession, userFor } from "@/lib/auth";
import { isDemo } from "@/lib/env";
import { cannotErase, eraseUser } from "@/lib/erase";
import { removeSignIn, whoIs } from "@/lib/firebase";

/** Swaps a finished Firebase sign-in for this site's own session. */
export async function enter(token: string, next: string): Promise<{ error?: string; unverified?: true }> {
  const who = typeof token === "string" ? await whoIs(token) : null;
  if (!who) return { error: "That sign-in didn’t go through. Try again." };
  if ("unverified" in who) return who;
  const user = await userFor(who.email, who.name);
  await startSession(user.id);
  redirect(safeNext(next, await homeFor(user)));
}

export async function signOut(form?: FormData) {
  await endSession();
  redirect(safeNext(form?.get("next"), "/"));
}

/** One tap into a sample account. Does nothing outside demo mode. */
export async function demoSignIn(form: FormData) {
  const email = String(form.get("email"));
  if (!isDemo() || !DEMO_EMAILS.includes(email)) redirect("/sign-in");
  const user = await (await getDb()).query.users.findFirst({ where: eq(users.email, email) });
  if (!user) redirect("/sign-in");
  await startSession(user.id);
  redirect(safeNext(form.get("next"), await homeFor(user)));
}

/** Deletes the account for good. A session isn't enough: they have to sign in again just before, so a borrowed phone can't do it. */
export async function deleteAccount(token: string): Promise<{ error: string }> {
  const user = await requireUser("/delete-account");
  const who = typeof token === "string" ? await whoIs(token) : null;
  if (!who || "unverified" in who || Date.now() / 1000 - Number(decodeJwt(token).auth_time) > 600) return { error: "That sign-in didn’t go through. Try again." };
  if (who.email !== user.email) return { error: `That’s a different account. Use the one for ${user.email}.` };
  const db = await getDb();
  const no = await cannotErase(db, user);
  if (no) return { error: no };
  if (!(await removeSignIn(token))) return { error: "We couldn’t delete it just now, and nothing has changed. Try again in a minute." };
  await eraseUser(db, user);
  await endSession();
  redirect("/delete-account?done=1");
}
