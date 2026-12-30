import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { homeFor, safeNext, startSession, userFor } from "@/lib/auth";
import { googleOn } from "@/lib/env";
import { whoIs, type Attempt } from "@/lib/google";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const jar = await cookies();
  const kept = jar.get("sb_google")?.value;
  jar.delete({ name: "sb_google", path: "/auth/google" });
  let attempt: (Attempt & { next: string }) | null = null;
  try {
    attempt = kept ? JSON.parse(kept) : null;
  } catch {}
  const code = q.get("code");
  if (!googleOn() || !attempt?.state || !code || q.get("state") !== attempt.state) redirect("/sign-in?problem=google");
  const who = await whoIs(code, attempt).catch(() => null);
  if (!who) redirect("/sign-in?problem=google");
  const user = await userFor(who.email, who.name);
  await startSession(user.id);
  redirect(safeNext(attempt.next, await homeFor(user)));
}
