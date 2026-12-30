"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { endSession, homeFor, safeNext, startSession, userFor } from "@/lib/auth";
import { isDemo } from "@/lib/env";
import { whoIs } from "@/lib/firebase";

/** Swaps a finished Firebase sign-in for this site's own session. */
export async function enter(token: string, next: string): Promise<{ error?: string; unverified?: true }> {
  const who = typeof token === "string" ? await whoIs(token) : null;
  if (!who) return { error: "That sign-in didn’t go through. Try again." };
  if ("unverified" in who) return who;
  const user = await userFor(who.email, who.name);
  await startSession(user.id);
  redirect(safeNext(next, await homeFor(user)));
}

export async function signOut() {
  await endSession();
  redirect("/");
}

/** One tap into a sample account. Does nothing outside demo mode. */
export async function demoSignIn(form: FormData) {
  const email = String(form.get("email"));
  if (!isDemo() || !["maya@example.com", "ama@example.com", "leo@example.com", "admin@example.com"].includes(email)) redirect("/sign-in");
  const user = await (await getDb()).query.users.findFirst({ where: eq(users.email, email) });
  if (!user) redirect("/sign-in");
  await startSession(user.id);
  redirect(safeNext(form.get("next"), await homeFor(user)));
}
