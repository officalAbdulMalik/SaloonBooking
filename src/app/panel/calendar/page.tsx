import type { Metadata } from "next";
import Link from "next/link";
import { moveVisit, unblock } from "@/actions/panel";
import { StatusTag } from "@/components/booking-bits";
import { Icon } from "@/components/icon";
import { Lanes } from "@/components/lanes";
import { MoveBoard } from "@/components/move-board";
import { rangeFor } from "@/components/ribbon";
import { Head } from "@/components/shell";
import { Submit } from "@/components/submit";
import { Avatar, button, Empty, LinkButton, Section } from "@/components/ui";
import { VisitActions } from "@/components/visit-actions";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { findUser, isUpcoming } from "@/lib/booking";
import { openDays, workingDays } from "@/lib/market";
import { depositOf } from "@/lib/payments";
import { dayBoard, filled, monday, nowIn } from "@/lib/panel";
import { canDo } from "@/lib/schedule";
import { addDays, clock, isDate, length, longDay, money, shortDay } from "@/lib/time";

export const metadata: Metadata = { title: "Calendar" };

export default async function Calendar({ searchParams }: PageProps<"/panel/calendar">) {
  const { salon, stylistId } = await requireStaff();
  const q = await searchParams;
  const now = nowIn(salon);
  const date = isDate(q.date) ? q.date : now.date;
  const week = q.view === "week";
  const at = (d: string, w = week) => `/panel/calendar?date=${d}${w ? "&view=week" : ""}`;
  const step = week ? 7 : 1;
  const first = monday(date);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  const boards = await Promise.all((week ? dates : [date]).map((d) => dayBoard(salon, d, stylistId)));
  const lanes = boards[0];
  const sel = week ? undefined : lanes.flatMap((l) => l.visits.map((v) => ({ ...v, chair: l.chair }))).find((v) => v.booking.ref === q.sel);
  const blocks = week ? [] : lanes.flatMap((l) => l.blocks.map((b) => ({ ...b, who: l.chair.name })));
  const canMove = sel && isUpcoming(sel.booking);
  const able = canMove ? lanes.map((l) => l.chair).filter((c) => canDo(c, sel.booking.serviceIds)) : [];
  const days = canMove && able.length ? await openDays(salon, able, workingDays(salon, able, 8, date < now.date ? now.date : date), { ignore: sel.booking.id, desk: true }) : [];
  const person = sel?.client.userId ? await findUser(await getDb(), sel.client.userId) : undefined;
  const paid = sel ? (await depositOf(await getDb(), [sel.booking.id])).get(sel.booking.id) : undefined;
  const deposit = paid?.status === "paid" ? paid.cents : 0;
  const tab = "inline-flex min-h-11 items-center px-5 text-[15px] font-semibold aria-[current=true]:bg-ink aria-[current=true]:text-white";
  return (
    <>
      <Head title="Calendar"><LinkButton kind="line" href={`/panel/block?date=${date}`}>Block time</LinkButton><LinkButton href={`/panel/new?date=${date}`} icon="plus">New booking</LinkButton></Head>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={at(addDays(date, -step))} aria-label="Earlier" className={button("line", "!px-3")}><Icon name="left" size={18} /></Link>
          <Link href={at(addDays(date, step))} aria-label="Later" className={button("line", "!px-3")}><Icon name="right" size={18} /></Link>
          <strong className="ml-2 text-lg font-semibold">{week ? `${shortDay(dates[0])} to ${longDay(dates[6])}` : longDay(date)}</strong>
          {date !== now.date && <LinkButton kind="ghost" href={at(now.date)}>Today</LinkButton>}
        </div>
        <div className="flex overflow-hidden rounded-[10px] border border-edge bg-white"><Link href={at(date, false)} aria-current={!week} className={tab}>Day</Link><Link href={at(date, true)} aria-current={week} className={tab}>Week</Link></div>
      </div>
      {week ? (
        <section aria-label="Week by chair" className="card overflow-x-auto p-5" tabIndex={0}>
          <table className="w-full min-w-[860px] border-separate border-spacing-1.5 text-left">
            <thead><tr><th className="w-[170px]"><span className="sr-only">Chair</span></th>{dates.map((d) => <th key={d} scope="col" className="px-1 text-[15px] font-semibold"><Link href={at(d, false)} className="underline-offset-4 hover:underline">{shortDay(d)}</Link></th>)}</tr></thead>
            <tbody>
              {lanes.map((l, i) => (
                <tr key={l.chair.id}>
                  <th scope="row" className="font-semibold"><span className="flex items-center gap-2.5"><Avatar name={l.chair.name} photo={l.chair.photo} size={36} />{l.chair.name}</span></th>
                  {boards.map((b, j) => {
                    const f = filled(b[i]);
                    const pct = Math.round(f.share * 100);
                    return (
                      <td key={j} className="h-[84px] rounded-lg p-0">
                        {f.day ? (
                          <Link href={at(dates[j], false)} className="flex h-full flex-col justify-between rounded-lg bg-ground p-2.5 hover:bg-pale"><strong className="font-semibold tabular-nums">{pct}%</strong><span className="block h-2 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-open" style={{ width: `${pct}%` }} /></span><span className="text-[13px] text-muted">{pct >= 97 ? "Full" : `${length(Math.round((f.day - f.work) / 5) * 5)} open`}</span></Link>
                        ) : <span className="hatch flex h-full items-center justify-center rounded-lg text-sm text-muted">Off</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-muted">How much of each chair’s working day is hands-on. Tap a day to open it.</p>
        </section>
      ) : lanes.length ? (
        <section aria-label="Day by chair" className="card p-5"><Lanes tall lanes={lanes} date={date} now={date === now.date ? now.min : undefined} chosen={sel?.booking.ref} range={rangeFor([...lanes.map((l) => l.hours), ...lanes.flatMap((l) => l.visits)])} /></section>
      ) : <div className="card px-6"><Empty title="No chairs yet"><LinkButton href="/panel/team/new">Add someone</LinkButton></Empty></div>}
      {sel && (
        <section aria-label="Selected visit" className="card flex flex-col gap-5 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-[26px]">{stylistId ? sel.client.name : <Link href={`/panel/clients?id=${sel.client.id}`} className="underline-offset-4 hover:underline">{sel.client.name}</Link>}</h2><p className="text-muted">{sel.booking.title}</p></div>
            <StatusTag status={sel.booking.status} />
          </div>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[["Time", `${clock(sel.start)} to ${clock(sel.end)}`], ["Chair", sel.chair.name], ["Visit total", `${money(sel.booking.totalCents)}${deposit ? `, ${money(deposit)} paid` : ""}`], ["Phone", sel.client.phone || "Not given"]].map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="text-[17px] font-semibold">{v}</dd></div>)}
          </dl>
          {(sel.booking.note || person?.hair.allergies || sel.client.notes) && (
            <div className="flex flex-col gap-1.5 rounded-lg bg-ground p-4">
              {sel.booking.note && <p><strong className="font-semibold">From them:</strong> {sel.booking.note}</p>}
              {person?.hair.allergies && <p><strong className="font-semibold">Allergies:</strong> {person.hair.allergies}</p>}
              {sel.client.notes && <p className="whitespace-pre-line"><strong className="font-semibold">Your notes:</strong> {sel.client.notes}</p>}
            </div>
          )}
          <VisitActions key={sel.booking.status} refCode={sel.booking.ref} status={sel.booking.status} started={sel.booking.startsAt <= new Date()} />
          {days.length > 0 && <details className="border-t border-line pt-2"><summary className="py-3 font-semibold">Move it</summary><MoveBoard key={sel.booking.ref + sel.booking.startsAt.toISOString()} action={moveVisit} refCode={sel.booking.ref} parts={sel.booking.parts} days={days} chairs={able.map(({ id, name, photo }) => ({ id, name, photo }))} openDeveloping={salon.openDeveloping} /></details>}
        </section>
      )}
      {blocks.length > 0 && (
        <Section title="Blocked time">
          <ul>{blocks.map((b) => <li key={b.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3"><span className="flex-1"><strong className="font-semibold">{b.who}</strong>, {b.start === 0 && b.end === 1440 ? "all day" : `${clock(b.start)} to ${clock(b.end)}`}<span className="text-muted">, {b.reason}</span></span><form action={unblock}><input type="hidden" name="id" value={b.id} /><Submit kind="line" confirm="Open this time again? If it covers several days, all of them open.">Open it again</Submit></form></li>)}</ul>
        </Section>
      )}
    </>
  );
}
