import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, gt, inArray, isNull } from "drizzle-orm";
import { unblock } from "@/actions/panel";
import { Head } from "@/components/shell";
import { Submit } from "@/components/submit";
import { Avatar, Empty, LinkButton, Section, Table } from "@/components/ui";
import { getDb } from "@/db";
import { chairTime } from "@/db/schema";
import { requireSalon } from "@/lib/auth";
import { finished, monday, nowIn, tipsSince } from "@/lib/panel";
import { loadChairs } from "@/lib/schedule";
import { addDays, clock, dayMonthLong, money, shortDay, toLocal, weekday } from "@/lib/time";

export const metadata: Metadata = { title: "Team and hours" };

export default async function Team() {
  const { salon } = await requireSalon();
  const db = await getDb();
  const today = nowIn(salon).date;
  const start = `${today.slice(0, 7)}-01`;
  const [chairs, done, tips] = await Promise.all([loadChairs(db, [salon.id]), finished(salon, start), tipsSince(salon, start)]);
  const off = chairs.length ? await db.select().from(chairTime).where(and(inArray(chairTime.stylistId, chairs.map((c) => c.id)), isNull(chairTime.bookingId), isNull(chairTime.waitlistId), gt(chairTime.endsAt, new Date()))).orderBy(asc(chairTime.startsAt)) : [];
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday(today), i));
  const pay = chairs.map((c) => { const mine = done.filter((d) => d.booking.stylistId === c.id); const total = mine.reduce((n, d) => n + d.booking.totalCents, 0); return { ...c, n: mine.length, total, tips: tips.get(c.id) ?? 0, due: Math.round((total * c.commissionPct) / 100) }; });
  const when = (b: (typeof off)[number]) => {
    const a = toLocal(b.startsAt, salon.timezone);
    const z = toLocal(b.endsAt, salon.timezone);
    if (a.min || z.min) return `${dayMonthLong(a.date)}, ${clock(a.min)} to ${clock(z.min)}`;
    const last = addDays(z.date, -1);
    return last === a.date ? `${dayMonthLong(a.date)}, whole day` : `${dayMonthLong(a.date)} to ${dayMonthLong(last)}`;
  };
  return (
    <>
      <Head title="Team and hours"><LinkButton href="/panel/team/new" icon="plus">Add someone</LinkButton></Head>
      <Section title="Usual hours">
        {chairs.length ? (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Usual hours">
            <table className="w-full min-w-[900px] border-separate border-spacing-y-1.5 text-left">
              <thead><tr><th className="w-[230px]"><span className="sr-only">Name</span></th>{dates.map((d) => <th key={d} scope="col" className="px-1.5 text-[15px] font-semibold">{shortDay(d).split(" ")[0]}</th>)}</tr></thead>
              <tbody>
                {chairs.map((c) => (
                  <tr key={c.id}>
                    <th scope="row" className="font-normal"><Link href={`/panel/team/${c.id}`} className="group flex items-center gap-3"><Avatar name={c.name} photo={c.photo} size={48} /><span><strong className="block font-semibold underline-offset-4 group-hover:underline">{c.name}</strong><span className="text-sm text-muted">{c.title}</span></span></Link></th>
                    {dates.map((d) => { const h = c.hours[weekday(d)]; return <td key={d} className="px-1"><Link href={`/panel/team/${c.id}`} aria-label={`Change ${c.name}’s hours`} className={`flex h-14 flex-col justify-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold tabular-nums ${h ? "bg-ground hover:bg-pale" : "hatch items-center text-muted"}`}>{h ? <><span className="whitespace-nowrap">{clock(h.start)} to {clock(h.end)}</span><span className="relative block h-1.5 rounded-full bg-line"><span className="absolute inset-y-0 rounded-full bg-open" style={{ left: `${((h.start - 420) / 900) * 100}%`, width: `${((h.end - h.start) / 900) * 100}%` }} /></span></> : "Off"}</Link></td>; })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty title="Nobody here yet">Add yourself first, then the rest of the team.</Empty>}
      </Section>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <Section title="Pay so far this month">
          {pay.length > 0 && <Table label="Pay" min={560} rows={pay} columns={[
            { head: "Chair", width: "34%", cell: (c) => c.name },
            { head: "Visits", right: true, cell: (c) => c.n },
            { head: "Services", right: true, cell: (c) => money(c.total) },
            { head: "Share", right: true, cell: (c) => `${c.commissionPct}%` },
            { head: "Card tips", right: true, cell: (c) => money(c.tips) },
            { head: "To pay out", right: true, cell: (c) => <strong className="font-semibold">{money(c.due + c.tips)}</strong> },
          ]} />}
          <p className="text-sm text-muted">Finished visits since {dayMonthLong(start)}. Tips paid by card in the app or on the website are added to what you pay out. Cash tips aren’t counted.</p>
        </Section>
        <Section title="Time off and blocks" right={<LinkButton kind="line" href="/panel/block?back=team">Add time off</LinkButton>}>
          {off.length ? <ul>{off.slice(0, 12).map((b) => <li key={b.id} className="flex items-center gap-3 border-t border-line py-3"><div className="flex-1"><strong className="font-semibold">{chairs.find((c) => c.id === b.stylistId)?.name}</strong><p className="text-[15px] text-muted">{when(b)}, {b.reason}</p></div><form action={unblock}><input type="hidden" name="id" value={b.id} /><Submit kind="ghost" confirm="Remove this and open the time again?">Remove</Submit></form></li>)}</ul> : <Empty title="Nothing planned" />}
        </Section>
      </div>
    </>
  );
}
