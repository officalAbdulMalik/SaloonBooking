import Link from "next/link";
import { offerNow } from "@/actions/panel";
import { STATUS } from "@/components/booking-bits";
import { Lanes } from "@/components/lanes";
import { rangeFor } from "@/components/ribbon";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Empty, LinkButton, Section, Stats, Tag } from "@/components/ui";
import { VisitActions } from "@/components/visit-actions";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { dayBoard, filled, nowIn, waitingFor } from "@/lib/panel";
import { loadServices } from "@/lib/schedule";
import { clock, length, longDay, money } from "@/lib/time";

export default async function Today() {
  const { salon, stylistId } = await requireStaff();
  const now = nowIn(salon);
  const [lanes, menu, waiting] = await Promise.all([dayBoard(salon, now.date, stylistId), loadServices(await getDb(), [salon.id]), stylistId ? [] : waitingFor(salon, now.date)]);
  if (stylistId && !Object.keys(lanes[0]?.chair.hours ?? {}).length)
    return <><Head title="Welcome in" /><div className="card px-6"><Empty title="Your hours aren’t set yet">Ask {salon.name} to add your working hours. Your day line shows here after that.</Empty></div></>;
  if (!lanes.length || !menu.length || !lanes.some((l) => Object.keys(l.chair.hours).length))
    return (
      <>
        <Head title="Welcome in" sub="Three things to set up and your day line is ready." />
        <Section title="Set up your salon">
          <ol className="flex flex-col">
            {([["Add your services", "Names, prices and how long each part takes", menu.length > 0, "/panel/services"], ["Add your chairs and hours", "Who works here, when, and what they do", lanes.some((l) => Object.keys(l.chair.hours).length > 0), "/panel/team"], ["Check your page and rules", "Address, notice and cancellation", false, "/panel/settings"]] as const).map(([t, s, done, href]) => (
              <li key={t} className="flex flex-wrap items-center gap-4 border-t border-line py-4"><div className="flex-1"><strong className="font-semibold">{t}</strong><p className="text-muted">{s}</p></div>{done ? <Tag tone="ok">Done</Tag> : <LinkButton kind="line" href={href}>Open</LinkButton>}</li>
            ))}
          </ol>
        </Section>
      </>
    );
  const all = lanes.flatMap((l) => l.visits.map((v) => ({ ...v, who: l.chair.name })));
  const real = all.filter((v) => v.booking.status !== "no_show");
  const fill = lanes.map(filled).reduce((a, f) => ({ work: a.work + f.work, day: a.day + f.day }), { work: 0, day: 0 });
  const next = all.filter((v) => ["pending", "confirmed", "arrived"].includes(v.booking.status)).sort((a, b) => a.start - b.start).slice(0, 5);
  const gaps = lanes
    .flatMap((l) => [...l.gaps.map((g) => ({ ...g, dev: false })), ...l.developing.map((g) => ({ ...g, dev: true }))].map((g) => ({ ...g, start: Math.max(g.start, Math.ceil(now.min / 15) * 15), chair: l.chair })))
    .filter((g) => g.end - g.start >= 20)
    .sort((a, b) => b.end - b.start - (a.end - a.start))
    .slice(0, 4);
  const room = (g: (typeof gaps)[number]) => menu.filter((s) => g.chair.serviceIds.includes(s.id) && s.applyMin + s.developMin + s.finishMin <= g.end - g.start).sort((a, b) => b.priceCents - a.priceCents)[0];
  return (
    <>
      <Head title={longDay(now.date)}><LinkButton kind="line" href="/panel/block">Block time</LinkButton><LinkButton href="/panel/new" icon="plus">New booking</LinkButton></Head>
      <Stats items={[["Booked today", money(real.reduce((n, v) => n + v.booking.totalCents, 0))], ["Chair time filled", `${fill.day ? Math.round((fill.work / fill.day) * 100) : 0}%`], ["Visits", real.length], ["Left to confirm", all.filter((v) => v.booking.status === "pending").length]]} />
      <Section title={`The day at ${clock(now.min)}`} right={<Link href="/panel/calendar" className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">Open calendar</Link>}>
        <Lanes lanes={lanes} date={now.date} now={now.min} range={rangeFor(lanes.map((l) => l.hours))} />
      </Section>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Section title="Coming in next">
          {next.length ? (
            <ul>
              {next.map((v) => (
                <li key={v.booking.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-3">
                  <strong className="w-12 font-semibold tabular-nums">{clock(v.start)}</strong>
                  <div className="min-w-0 flex-[1_1_180px]"><Link href={`/panel/calendar?date=${now.date}&sel=${v.booking.ref}`} className="font-semibold underline-offset-4 hover:underline">{v.client.name}</Link><p className="text-[15px] text-muted">{v.booking.title} with {v.who.split(" ")[0]}</p></div>
                  <Tag tone={STATUS[v.booking.status][1]}>{v.booking.status === "pending" ? "Not confirmed" : STATUS[v.booking.status][0]}</Tag>
                  <VisitActions compact refCode={v.booking.ref} status={v.booking.status} started={v.start <= now.min} />
                </li>
              ))}
            </ul>
          ) : <Empty title="Nobody else today" />}
        </Section>
        <Section title="Gaps worth filling">
          {waiting.length > 0 && (
            <ActionForm action={offerNow} className="flex flex-wrap items-center gap-3 rounded-lg bg-pale px-4 py-3">
              <input type="hidden" name="date" value={now.date} />
              <span className="flex-1"><strong className="font-semibold">{waiting.length} on today’s waitlist</strong></span>
              <Submit kind="line">Offer open time</Submit>
            </ActionForm>
          )}
          {gaps.length ? (
            <ul>
              {gaps.map((g) => {
                const fit = room(g);
                return (
                  <li key={g.chair.id + g.start} className="flex flex-wrap items-center gap-3 border-t border-line py-3">
                    <div className="min-w-0 flex-1"><strong className="font-semibold">{g.chair.name}, {clock(g.start)} to {clock(g.end)}</strong><p className="text-[15px] text-muted">{length(g.end - g.start)}{g.dev ? " while colour develops" : ""}{fit ? `. Long enough for ${fit.name.toLowerCase()}` : ""}</p></div>
                    <LinkButton kind="line" href={`/panel/new?date=${now.date}&stylist=${g.chair.id}&start=${g.start}`}>Book someone in</LinkButton>
                  </li>
                );
              })}
            </ul>
          ) : <Empty title="The rest of today is full" />}
        </Section>
      </div>
    </>
  );
}
