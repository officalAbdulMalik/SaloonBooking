import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { appCodes, memberships, salons, sessions, stylistInvites, stylists, users, type Salon, type User } from "@/db/schema";
import { adminEmails } from "./env";

const COOKIE = "sb_session";
const DAYS = 60;
/** The sample people anyone can become in demo mode, and only there. */
export const DEMO_EMAILS = ["maya@example.com", "ama@example.com", "leo@example.com", "admin@example.com"];
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** The account for an email somebody has just proved is theirs, made on the first visit. */
export async function userFor(email: string, name = ""): Promise<User> {
  const db = await getDb();
  await db.insert(users).values({ email, name, prefs: { reminders: true, waitlist: true, trim: true, offers: false } }).onConflictDoNothing();
  let [user] = await db.select().from(users).where(eq(users.email, email));
  if (user.role !== "admin" && adminEmails().includes(email)) [user] = await db.update(users).set({ role: "admin" }).where(eq(users.id, user.id)).returning();
  return user;
}

export async function newSession(userId: string) {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + DAYS * 864e5);
  await db.insert(sessions).values({ tokenHash: sha(token), userId, expiresAt });
  return { token, expiresAt };
}

/** The phone app sends its session in a header. Browsers keep theirs in a cookie. */
export const appToken = async () => (await headers()).get("authorization")?.match(/^Bearer (\S+)$/)?.[1];

/**
 * Signing in to the phone app through the website, which is how Google sign-in works there.
 * The app sends a hash first and the secret behind it later, so a code picked up by another app is useless.
 */
export const isChallenge = (c: unknown): c is string => typeof c === "string" && /^[A-Za-z0-9_-]{43}$/.test(c);
export async function newAppCode(userId: string, challenge: string) {
  const db = await getDb();
  await db.delete(appCodes).where(lt(appCodes.expiresAt, new Date()));
  const code = randomBytes(32).toString("base64url");
  await db.insert(appCodes).values({ codeHash: sha(code), userId, challenge, expiresAt: new Date(Date.now() + 2 * 60000) });
  return code;
}
export async function takeAppCode(code: string, verifier: string): Promise<User | null> {
  const db = await getDb();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const [used] = await db.delete(appCodes).where(eq(appCodes.codeHash, sha(code))).returning();
  if (!used || used.challenge !== challenge || used.expiresAt < new Date()) return null;
  return (await db.query.users.findFirst({ where: eq(users.id, used.userId) })) ?? null;
}

export async function startSession(userId: string) {
  const { token, expiresAt } = await newSession(userId);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "1", path: "/", expires: expiresAt });
}

export async function endSession() {
  const jar = await cookies();
  const token = (await appToken()) ?? jar.get(COOKIE)?.value;
  if (token) await (await getDb()).delete(sessions).where(eq(sessions.tokenHash, sha(token)));
  jar.delete(COOKIE);
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await appToken()) ?? (await cookies()).get(COOKIE)?.value;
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
