import { currentUser, isChallenge, newAppCode } from "@/lib/auth";

/** Hands the app a short-lived code. The session cookie isn't sent from other sites, so only this site's own button gets here signed in. */
export async function POST(req: Request) {
  const challenge = (await req.formData()).get("challenge");
  const user = await currentUser();
  if (!user || !isChallenge(challenge)) return new Response(null, { status: 303, headers: { Location: "/sign-in" } });
  return new Response(null, { status: 303, headers: { Location: `saloonbooking://signed-in?code=${await newAppCode(user.id, challenge)}`, "Cache-Control": "no-store" } });
}
