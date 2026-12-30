import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { DEMO_EMAILS, endSession, newSession, takeAppCode, userFor } from "@/lib/auth";
import { isDemo } from "@/lib/env";
import { whoIs } from "@/lib/firebase";

const Ways = z.union([
  z.object({ idToken: z.string().max(5000) }),
  z.object({ code: z.string().max(100), verifier: z.string().min(43).max(128) }),
  z.object({ demo: z.string().refine((e) => DEMO_EMAILS.includes(e)) }),
]);
const no = (error: string) => Response.json({ error }, { status: 422 });

/** Swaps a finished sign-in for a session the phone app keeps. */
export async function POST(req: Request) {
  const way = Ways.safeParse(await req.json().catch(() => null));
  if (!way.success) return no("That sign-in didn’t go through. Try again.");
  let user;
  if ("idToken" in way.data) {
    const who = await whoIs(way.data.idToken);
    if (who && "unverified" in who) return Response.json({ unverified: true });
    user = who && (await userFor(who.email, who.name));
  } else if ("code" in way.data) user = await takeAppCode(way.data.code, way.data.verifier);
  else if (isDemo()) user = await (await getDb()).query.users.findFirst({ where: eq(users.email, way.data.demo) });
  if (!user) return no("That sign-in didn’t go through. Try again.");
  return Response.json({ token: (await newSession(user.id)).token });
}

export async function DELETE() {
  await endSession();
  return Response.json({});
}
