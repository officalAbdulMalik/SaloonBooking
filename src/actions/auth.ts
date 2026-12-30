"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { endSession, issueCode, mySalon, redeemCode, safeNext, startSession } from "@/lib/auth";
import { isDemo } from "@/lib/env";
import { sendCode } from "@/lib/mail";

export type SignInState = { step: "email" | "code"; email?: string; shown?: string; error?: string };

export async function signIn(prev: SignInState, form: FormData): Promise<SignInState> {
  const intent = form.get("intent");
  if (intent === "restart") return { step: "email" };
  const parsed = z.string().trim().toLowerCase().email().max(200).safeParse(form.get("email"));
  if (!parsed.success) return { step: "email", error: "Enter the email you’d like the code sent to." };
  const email = parsed.data;

  if (intent !== "verify") {
    const made = await issueCode(email);
    if ("error" in made) return { step: prev.step, email, error: made.error };
    const out = await sendCode(email, made.code);
    if (!out.sent) return { step: "email", email, error: "We couldn’t send a code just now. Try again in a minute." };
    return { step: "code", email, shown: out.shown };
  }

  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  const user = code.length === 6 ? await redeemCode(email, code) : null;
  if (!user) return { ...prev, step: "code", email, error: "That code didn’t match. Check it, or send a new one." };
  await startSession(user.id);
  const home = user.role === "admin" ? "/admin" : (await mySalon(user.id)) ? "/panel" : "/find";
  redirect(safeNext(form.get("next"), home));
}

export async function signOut() {
  await endSession();
  redirect("/");
}

/** One tap into a sample account. Does nothing outside demo mode. */
export async function demoSignIn(form: FormData) {
  const email = String(form.get("email"));
  if (!isDemo() || !["maya@example.com", "ama@example.com", "admin@example.com"].includes(email)) redirect("/sign-in");
  const user = await (await getDb()).query.users.findFirst({ where: eq(users.email, email) });
  if (!user) redirect("/sign-in");
  await startSession(user.id);
  redirect(safeNext(form.get("next"), user.role === "admin" ? "/admin" : (await mySalon(user.id)) ? "/panel" : "/find"));
}
