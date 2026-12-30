import "server-only";
import { and, asc, count, desc, eq, gt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { chatMessages, clients, conversations, salons, users, type Side } from "@/db/schema";
import { enqueue, ownersOf } from "./notices";
import { keepPhoto } from "./photos";

export class ChatError extends Error {}

export async function openChat(db: Db, salonId: string, userId: string): Promise<string> {
  await db.insert(conversations).values({ salonId, userId }).onConflictDoNothing();
  const [c] = await db.select({ id: conversations.id }).from(conversations).where(and(eq(conversations.salonId, salonId), eq(conversations.userId, userId)));
  return c.id;
}

/** One conversation, but only for the customer in it or the salon in it. */
export async function readChat(db: Db, id: string, as: { userId: string } | { salonId: string }) {
  const side: Side = "userId" in as ? "customer" : "salon";
  const [row] = await db
    .select({ chat: conversations, salon: salons, user: users })
    .from(conversations)
    .innerJoin(salons, eq(salons.id, conversations.salonId))
    .innerJoin(users, eq(users.id, conversations.userId))
    .where(and(eq(conversations.id, id), "userId" in as ? eq(conversations.userId, as.userId) : eq(conversations.salonId, as.salonId)));
  if (!row) return null;
  const messages = (await db.select().from(chatMessages).where(eq(chatMessages.conversationId, id)).orderBy(desc(chatMessages.createdAt)).limit(200)).reverse();
  // Seen up to the newest message shown, so one that lands meanwhile still counts as new.
  const newest = messages.findLast((m) => m.side !== side);
  const seen = side === "customer" ? conversations.customerSeenAt : conversations.salonSeenAt;
  if (newest && newest.createdAt > (side === "customer" ? row.chat.customerSeenAt : row.chat.salonSeenAt)) {
    // Copied inside the database, because its clock is finer than JavaScript’s and rounding down would leave it unread.
    const at = sql`(SELECT m.created_at FROM chat_messages m WHERE m.id = ${newest.id})`;
    await db.update(conversations).set(side === "customer" ? { customerSeenAt: at } : { salonSeenAt: at }).where(and(eq(conversations.id, id), sql`${seen} < ${at}`));
  }
  return { ...row, side, messages };
}

export async function say(db: Db, id: string, as: { userId: string } | { salonId: string }, body: string, picture: Uint8Array | null = null) {
  const side: Side = "userId" in as ? "customer" : "salon";
  const [row] = await db
    .select({ chat: conversations, salon: salons, user: users })
    .from(conversations)
    .innerJoin(salons, eq(salons.id, conversations.salonId))
    .innerJoin(users, eq(users.id, conversations.userId))
    .where(and(eq(conversations.id, id), "userId" in as ? eq(conversations.userId, as.userId) : eq(conversations.salonId, as.salonId)));
  if (!row) throw new ChatError("That conversation isn’t here any more.");
  if (side === "customer" && row.user.paused) throw new ChatError("Your account is paused. Write to us from the help page.");
  const [{ n }] = await db.select({ n: count() }).from(chatMessages).where(and(eq(chatMessages.conversationId, id), eq(chatMessages.side, side), gt(chatMessages.createdAt, new Date(Date.now() - 10 * 60000))));
  if (n >= 20) throw new ChatError("That’s a lot of messages at once. Wait a few minutes, then carry on.");
  await db.transaction(async (tx) => {
    await tx.insert(chatMessages).values({ conversationId: id, side, body, photo: picture && (await keepPhoto(tx, as, picture)) });
    await tx.update(conversations).set({ lastAt: new Date() }).where(eq(conversations.id, id));
    // One email per batch of unread messages: the key only changes once the other side has read what is there.
    const seen = side === "customer" ? row.chat.salonSeenAt : row.chat.customerSeenAt;
    const from = side === "customer" ? row.user.name || "A customer" : row.salon.name;
    for (const to of side === "customer" ? await ownersOf(tx, row.salon.id) : [row.user.email])
      await enqueue(tx, { key: `chat:${id}:${side}:${seen.getTime()}:${to}`, to, subject: `New message from ${from}`, body: body ? `${from} wrote:\n\n${body}${picture ? "\n\nThey sent a photo too." : ""}` : `${from} sent you a photo.\n\nOpen the conversation to see it.`, path: side === "customer" ? `/panel/messages?id=${id}` : `/messages/${id}`, label: "Read and reply" });
  });
}

export async function chats(db: Db, as: { userId: string } | { salonId: string }) {
  const side: Side = "userId" in as ? "customer" : "salon";
  const seen = side === "customer" ? conversations.customerSeenAt : conversations.salonSeenAt;
  return db
    .select({
      id: conversations.id,
      lastAt: conversations.lastAt,
      salon: { name: salons.name, photo: salons.photo, timezone: salons.timezone },
      person: { name: sql<string>`coalesce(nullif(${users.name}, ''), ${clients.name}, 'A customer')`, photo: users.photo },
      last: sql<string | null>`(SELECT coalesce(nullif(m.body, ''), 'Sent a photo') FROM chat_messages m WHERE m.conversation_id = ${conversations.id} ORDER BY m.created_at DESC LIMIT 1)`,
      unread: sql<number>`(SELECT count(*)::int FROM chat_messages m WHERE m.conversation_id = ${conversations.id} AND m.side <> ${side} AND m.created_at > ${seen})`,
    })
    .from(conversations)
    .innerJoin(salons, eq(salons.id, conversations.salonId))
    .innerJoin(users, eq(users.id, conversations.userId))
    .leftJoin(clients, and(eq(clients.salonId, conversations.salonId), eq(clients.userId, conversations.userId)))
    .where(and("userId" in as ? eq(conversations.userId, as.userId) : eq(conversations.salonId, as.salonId), sql`EXISTS (SELECT 1 FROM chat_messages m WHERE m.conversation_id = ${conversations.id})`))
    .orderBy(desc(conversations.lastAt), asc(conversations.id))
    .limit(200);
}

export const unread = async (db: Db, as: { userId: string } | { salonId: string }) => (await chats(db, as)).filter((c) => c.unread).length;
