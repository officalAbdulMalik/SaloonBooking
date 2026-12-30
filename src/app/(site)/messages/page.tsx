import type { Metadata } from "next";
import { ChatList } from "@/components/chat-list";
import { Empty, LinkButton } from "@/components/ui";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { chats } from "@/lib/chat";
import { HOME_TZ } from "@/lib/market";

export const metadata: Metadata = { title: "Messages" };

export default async function Messages() {
  const user = await requireUser("/messages");
  const list = await chats(await getDb(), { userId: user.id });
  return (
    <main id="main" className="wrap flex max-w-[760px] flex-col gap-6 py-8 pb-16">
      <h1 className="text-[clamp(30px,4vw,44px)]">Messages</h1>
      <div className="card p-2">
        {list.length ? <ChatList rows={list.map((c) => ({ id: c.id, name: c.salon.name, photo: c.salon.photo, last: c.last, unread: c.unread, at: c.lastAt }))} href={(id) => `/messages/${id}`} tz={(r) => list.find((c) => c.id === r.id)?.salon.timezone ?? HOME_TZ} /> : <div className="px-4"><Empty title="No messages yet"><p>Open a salon’s page or one of your bookings to write to them.</p><LinkButton href="/find">Find a salon</LinkButton></Empty></div>}
      </div>
    </main>
  );
}
