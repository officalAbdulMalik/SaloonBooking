import type { Metadata } from "next";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { reply } from "@/actions/panel";
import { ChatBox } from "@/components/chat-box";
import { ChatList, chatTime } from "@/components/chat-list";
import { Head } from "@/components/shell";
import { Avatar, Empty, LinkButton } from "@/components/ui";
import { getDb } from "@/db";
import { clients } from "@/db/schema";
import { requireSalon } from "@/lib/auth";
import { chats, readChat } from "@/lib/chat";

export const metadata: Metadata = { title: "Messages" };

export default async function Messages({ searchParams }: PageProps<"/panel/messages">) {
  const { salon } = await requireSalon();
  const db = await getDb();
  const id = z.uuid().safeParse((await searchParams).id);
  const chat = id.success ? await readChat(db, id.data, { salonId: salon.id }) : null;
  const list = await chats(db, { salonId: salon.id });
  const [client] = chat ? await db.select().from(clients).where(and(eq(clients.salonId, salon.id), eq(clients.userId, chat.user.id))) : [];
  const name = client?.name || chat?.user.name || "A customer";
  return (
    <>
      <Head title="Messages" />
      <div className="grid items-start gap-5 xl:grid-cols-[360px_1fr]">
        <section aria-label="Conversations" className={`card p-2 ${chat ? "max-xl:order-last" : ""}`}>
          {list.length ? <ChatList rows={list.map((c) => ({ id: c.id, name: c.person.name, photo: c.person.photo, last: c.last, unread: c.unread, at: c.lastAt }))} href={(x) => `/panel/messages?id=${x}`} chosen={chat?.chat.id} tz={() => salon.timezone} /> : <div className="px-4"><Empty title="No messages yet">Customers can write to you from your page or their booking.</Empty></div>}
        </section>
        {chat ? (
          <section aria-label={`Conversation with ${name}`} className="card flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-3.5"><Avatar name={name} photo={chat.user.photo} size={48} /><h2 className="flex-1 text-2xl">{name}</h2>{client && <LinkButton kind="line" href={`/panel/clients?id=${client.id}`}>Client notes</LinkButton>}</div>
            <ChatBox key={chat.chat.id} id={chat.chat.id} side="salon" other={name.split(" ")[0]} action={reply} lines={chat.messages.map((m) => ({ id: m.id, side: m.side, body: m.body, photo: m.photo, at: chatTime(m.createdAt, salon.timezone) }))} />
          </section>
        ) : list.length > 0 && <section className="card px-6"><Empty title="Pick a conversation">Or start one from <Link href="/panel/clients" className="font-semibold text-deep underline underline-offset-4">Clients</Link>.</Empty></section>}
      </div>
    </>
  );
}
