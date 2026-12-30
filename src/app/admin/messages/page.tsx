import type { Metadata } from "next";
import { asc, desc } from "drizzle-orm";
import { answered } from "@/actions/admin";
import { Head } from "@/components/shell";
import { Submit } from "@/components/submit";
import { button, Empty, Tag } from "@/components/ui";
import { getDb } from "@/db";
import { contactMessages } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { HOME_TZ } from "@/lib/market";
import { clock, dayMonthLong, toLocal } from "@/lib/time";

export const metadata: Metadata = { title: "Messages" };

export default async function Messages() {
  await requireAdmin();
  const list = await (await getDb()).select().from(contactMessages).orderBy(asc(contactMessages.answered), desc(contactMessages.createdAt)).limit(100);
  return (
    <>
      <Head title="Messages" sub="Sent from the help page" />
      {list.length ? list.map((m) => {
        const at = toLocal(m.createdAt, HOME_TZ);
        return (
          <article key={m.id} className="card flex flex-col gap-3 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><strong className="text-lg font-semibold">{m.name}</strong><p className="break-words text-[15px] text-muted">{m.email}, {dayMonthLong(at.date)} at {clock(at.min)}{m.bookingRef && `, booking ${m.bookingRef}`}</p></div><Tag tone={m.answered ? "quiet" : "warn"}>{m.answered ? "Answered" : "Waiting"}</Tag></div>
            <p className="whitespace-pre-line break-words">{m.body}</p>
            <div className="flex flex-wrap gap-2"><a className={button(m.answered ? "line" : "solid")} href={`mailto:${m.email}?subject=${encodeURIComponent("Your message to SaloonBooking")}`}>Reply by email</a><form action={answered}><input type="hidden" name="id" value={m.id} /><Submit kind="line" name="to" value={m.answered ? "no" : "yes"}>{m.answered ? "Mark as waiting" : "Mark as answered"}</Submit></form></div>
          </article>
        );
      }) : <div className="card px-6"><Empty title="No messages yet">Anything sent from the help page lands here.</Empty></div>}
    </>
  );
}
