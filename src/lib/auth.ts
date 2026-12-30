import "server-only";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { loginCodes, memberships, salons, sessions, stylistInvites, stylists, users, type Salon, type User } from "@/db/schema";
import { adminEmails } from "./env";

const COOKIE = "sb_session";
const DAYS = 60;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function issueCode(email: string): Promise<{ code: string } | { error: string }> {
  const db = await getDb();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(loginCodes)
    .where(and(eq(loginCodes.email, email), gt(loginCodes.createdAt, new Date(Date.now() - 36e5))));
  if (n >= 5) return { error: "That’s a lot of codes. Wait an hour, then try again." };
  const code = String(randomInt(1e6)).padStart(6, "0");
  await db.insert(loginCodes).values({ email, codeHash: sha(`${email}:${code}`), expiresAt: new Date(Date.now() + 10 * 60000) });
  return { code };
}

export async function redeemCode(email: string, code: string): Promise<User | null> {
  const db = await getDb();
  const [latest] = await db
    .select()
    .from(loginCodes)
    .where(and(eq(loginCodes.email, email), eq(loginCodes.used, false), gt(loginCodes.expiresAt, new Date())))
    .orderBy(desc(loginCodes.createdAt))
    .limit(1);
  if (!latest) return null;
  // Counted in the database before comparing, so parallel guesses can't slip past the limit.
  const [tried] = await db
    .update(loginCodes)
    .set({ attempts: sql`${loginCodes.attempts} + 1` })
    .where(and(eq(loginCodes.id, latest.id), sql`${loginCodes.attempts} < 5`, eq(loginCodes.used, false)))
    .returning();
  if (!tried || tried.codeHash !== sha(`${email}:${code}`)) return null;
  const spent = await db.update(loginCodes).set({ used: true }).where(and(eq(loginCodes.id, latest.id), eq(loginCodes.used, false))).returning();
  if (!spent.length) return null;

  return userFor(email);
}

/** The account for an email somebody has just proved is theirs, made on the first visit. */
export async function userFor(email: string, name = ""): Promise<User> {
  const db = await getDb();
  await db.insert(users).values({ email, name, prefs: { reminders: true, waitlist: true, trim: true, offers: false } }).onConflictDoNothing();
  let [user] = await db.select().from(users).where(eq(users.email, email));
  if (user.role !== "admin" && adminEmails().includes(email)) [user] = await db.update(users).set({ role: "admin" }).where(eq(users.id, user.id)).returning();
  return user;
}

export async function startSession(userId: string) {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + DAYS * 864e5);
  await db.insert(sessions).values({ tokenHash: sha(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "1", path: "/", expires: expiresAt });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await (await getDb()).delete(sessions).where(eq(sessions.tokenHash, sha(token)));
  jar.delete(COOKIE);
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha(token)), gt(sessions.expiresAt, new Date())));
  return row?.user ?? null;
});

export async function requireUser(next = "/you"): Promise<User> {
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  return user;
}

type Place = { salon: Salon; role: "owner" | "stylist"; stylistId: string | null };
export const mySalon = cache(async (userId: string): Promise<Place | null> => {
  const db = await getDb();
  const [row] = await db
    .select({ salon: salons, role: memberships.role, stylistId: memberships.stylistId })
    .from(memberships)
    .innerJoin(salons, eq(salons.id, memberships.salonId))
    .where(eq(memberships.userId, userId))
    .limit(1);
  return row ?? null;
});

/**
 * For the few panel pages and actions a stylist may use. When stylistId is set, the caller must keep to that one chair.
 * The salon always comes from the session, never from the request.
 */
export async function requireStaff() {
  const user = await requireUser("/panel");
  const mine = await mySalon(user.id);
  if (!mine) redirect((await invitesFor(user.email)).length ? "/invite" : "/list-your-salon");
  return { user, ...mine };
}

/** Every other salon panel page and action goes through this. Owners only. */
export async function requireSalon() {
  const mine = await requireStaff();
  if (mine.role !== "owner") redirect("/panel");
  return mine;
}

export async function invitesFor(email: string) {
  const db = await getDb();
  return db
    .select({ stylistId: stylistInvites.stylistId, salon: salons, stylist: stylists.name })
    .from(stylistInvites)
    .innerJoin(salons, eq(salons.id, stylistInvites.salonId))
    .innerJoin(stylists, and(eq(stylists.id, stylistInvites.stylistId), eq(stylists.active, true)))
    .where(eq(stylistInvites.email, email));
}

export async function requireAdmin() {
  const user = await requireUser("/admin");
  if (user.role !== "admin") redirect("/");
  return user;
}

/** Only paths on this site, so a sign-in link can't send someone elsewhere. */
export const safeNext = (next: unknown, fallback: string) =>
  typeof next === "string" && /^\/(?![/\\])[^\\\s]*$/.test(next) ? next : fallback;

/** Where someone lands after signing in, if they weren’t on their way somewhere. */
export const homeFor = async (user: User) => (user.role === "admin" ? "/admin" : (await mySalon(user.id)) ? "/panel" : (await invitesFor(user.email)).length ? "/invite" : "/find");
