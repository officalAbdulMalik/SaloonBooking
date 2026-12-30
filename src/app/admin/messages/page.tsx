import type { Metadata } from "next";
import { asc, desc } from "drizzle-orm";
import { answered } from "@/actions/admin";
import { Head } from "@/components/shell";
import { Submit } from "@/components/submit";
import { button, Empty, Section, Tag } from "@/components/ui";
import { getDb } from "@/db";
import { contactMessages, outbox } from "@/db/schema";
import { emailOn } from "@/lib/env";
import { requireAdmin } from "@/lib/auth";
import { HOME_TZ } from "@/lib/market";
import { clock, dayMonthLong, toLocal } from "@/lib/time";

export const metadata: Metadata = { title: "Messages" };

export default async function Messages() {
  await requireAdmin();
  const list = await (await getDb()).select().from(contactMessages).orderBy(asc(contactMessages.answered), desc(contactMessages.createdAt)).limit(100);
  const mail = await (await getDb()).select().from(outbox).orderBy(desc(outbox.createdAt)).limit(40);
  const STATE = { queued: ["Waiting", "warn"], sending: ["Sending", "warn"], sent: ["Sent", "ok"], failed: ["Failed", "warn"], skipped: ["Not sent", "quiet"] } as const;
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
      <Section title="Emails going out">
        {!emailOn() && <p className="rounded-lg bg-warn px-4 py-3 text-[15px] text-warnink">Email isn’t connected, so these were written but not sent.</p>}
        {mail.length ? <ul>{mail.map((m) => { const at = toLocal(m.createdAt, HOME_TZ); return <li key={m.id} className="border-t border-line first:border-0"><details><summary className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3"><span className="min-w-0 flex-[1_1_260px]"><strong className="block break-words font-semibold">{m.subject}</strong><span className="break-words text-[15px] text-muted">{m.email}, {dayMonthLong(at.date)} at {clock(at.min)}</span></span><Tag tone={STATE[m.status][1]}>{STATE[m.status][0]}</Tag></summary><p className="whitespace-pre-line break-words rounded-lg bg-ground p-4 text-[15px]">{m.body}</p></details></li>; })}</ul> : <Empty title="Nothing yet">Booking emails, reminders and invitations are listed here.</Empty>}
      </Section>
    </>
  );
}
