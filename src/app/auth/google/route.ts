import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { googleOn, siteUrl } from "@/lib/env";
import { googlePage, newAttempt } from "@/lib/google";

export async function GET(request: Request) {
  if (!googleOn()) redirect("/sign-in");
  const attempt = newAttempt();
  const next = safeNext(new URL(request.url).searchParams.get("next"), "");
  // Lax, because Google sends the person back from its own site.
  (await cookies()).set("sb_google", JSON.stringify({ ...attempt, next }), { httpOnly: true, sameSite: "lax", secure: siteUrl().startsWith("https:"), path: "/auth/google", maxAge: 600 });
  redirect(googlePage(attempt));
}
