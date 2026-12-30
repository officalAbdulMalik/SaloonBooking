import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { sendMessage } from "@/actions/customer";
import { ChatBox } from "@/components/chat-box";
import { chatTime } from "@/components/chat-list";
import { Icon } from "@/components/icon";
import { Avatar } from "@/components/ui";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { readChat } from "@/lib/chat";

export const metadata: Metadata = { title: "Messages" };

export default async function Chat({ params }: PageProps<"/messages/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/messages/${id}`);
  const chat = z.uuid().safeParse(id).success ? await readChat(await getDb(), id, { userId: user.id }) : null;
  if (!chat) notFound();
  const { salon } = chat;
  return (
    <main id="main" className="wrap flex max-w-[760px] flex-col gap-5 py-5 pb-10">
      <Link href="/messages" className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-semibold text-muted hover:text-ink"><Icon name="left" size={18} />Messages</Link>
      <div className="flex items-center gap-4"><Avatar name={salon.name} photo={salon.photo} size={56} /><div className="min-w-0"><h1 className="text-[28px]">{salon.status === "live" ? <Link href={`/salons/${salon.slug}`} className="underline-offset-4 hover:underline">{salon.name}</Link> : salon.name}</h1><p className="text-[15px] text-muted">{salon.address}</p></div></div>
      <ChatBox id={id} side="customer" other={salon.name} action={sendMessage} lines={chat.messages.map((m) => ({ id: m.id, side: m.side, body: m.body, photo: m.photo, at: chatTime(m.createdAt, salon.timezone) }))} />
    </main>
  );
}
