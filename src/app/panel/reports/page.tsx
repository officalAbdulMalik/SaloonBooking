import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { reportReview } from "@/actions/panel";
import { Columns, Rows } from "@/components/bars";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { button, Empty, Label, Photo, Section, Table, Tag } from "@/components/ui";
import { getDb } from "@/db";
import { bookings, reviews, users } from "@/db/schema";
import { requireSalon } from "@/lib/auth";
import { finished, monday, nowIn } from "@/lib/panel";
import { loadChairs } from "@/lib/schedule";
import { addDays, clock, dayMonth, money, toLocal, weekday, weekdayName } from "@/lib/time";

export const metadata: Metadata = { title: "Reports" };
const SOURCE = { search: "SaloonBooking search", link: "Your booking link", desk: "At the desk", waitlist: "Waitlist offers" } as const;
const STEPS = ["#eef4f0", "#cfe0d7", "#a5c6b5", "#6fa189", "#3c7d62", "#16503c"];

export default async function Reports() {
  const { salon } = await requireSalon();
  const db = await getDb();
  const today = nowIn(salon).date;
  const from = addDays(monday(today), -49);
  const [done, chairs, said] = await Promise.all([
    finished(salon, from),
    loadChairs(db, [salon.id]),
    db.select({ r: reviews, name: users.name, title: bookings.title }).from(reviews).innerJoin(bookings, eq(bookings.id, reviews.bookingId)).leftJoin(users, eq(users.id, reviews.userId)).where(eq(reviews.salonId, salon.id)).orderBy(desc(reviews.createdAt)).limit(6),
  ]);
  const at = done.map((d) => ({ ...d.booking, on: toLocal(d.booking.startsAt, salon.timezone) }));
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(from, i * 7)).map((w) => { const v = at.filter((b) => b.on.date >= w && b.on.date < addDays(w, 7)).reduce((n, b) => n + b.totalCents, 0); return { key: w, label: dayMonth(w), value: v, text: v >= 100000 ? `$${(v / 100000).toFixed(1)}k` : money(Math.round(v / 100) * 100), title: `Week of ${dayMonth(w)}: ${money(v)}` }; });
  const earners = Object.entries(at.flatMap((b) => b.lines).reduce<Record<string, number>>((m, l) => ({ ...m, [l.name]: (m[l.name] ?? 0) + l.cents }), {})).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => ({ key: k, label: k, value: v, text: money(v) }));
  const sources = (Object.keys(SOURCE) as (keyof typeof SOURCE)[]).map((k) => ({ id: k, name: SOURCE[k], n: at.filter((b) => b.source === k).length })).sort((a, b) => b.n - a.n);

  // How full each hour of each weekday was: hands-on minutes over the minutes people were working, up to yesterday.
  const past = at.filter((b) => b.on.date < today);
  const span = Math.max(0, ...Array.from({ length: 56 }, (_, i) => i).filter((i) => addDays(from, i) < today).map((i) => i + 1));
  const days = [1, 2, 3, 4, 5, 6, 0].filter((w) => chairs.some((c) => c.hours[w]));
  const open = chairs.flatMap((c) => Object.values(c.hours));
  const hours = open.length ? Array.from({ length: Math.ceil(Math.max(...open.map((h) => h.end)) / 60) - Math.floor(Math.min(...open.map((h) => h.start)) / 60) }, (_, i) => Math.floor(Math.min(...open.map((h) => h.start)) / 60) + i) : [];
  const lap = (a: number, b: number, h: number) => Math.max(0, Math.min(b, h * 60 + 60) - Math.max(a, h * 60));
  const heat = days.map((w) => {
    const times = Array.from({ length: span }, (_, i) => addDays(from, i)).filter((d) => weekday(d) === w).length;
    return { w, name: weekdayName(addDays("2026-02-01", w)), cells: hours.map((h) => {
      const room = times * chairs.reduce((n, c) => n + (c.hours[w] ? lap(c.hours[w].start, c.hours[w].end, h) : 0), 0);
      const used = past.filter((b) => weekday(b.on.date) === w).reduce((n, b) => { let t = b.on.min; for (const p of b.parts) { if (p.kind === "work") n += lap(t, t + p.min, h); t += p.min; } return n; }, 0);
      return { h, share: room ? Math.min(1, used / room) : null };
    }) };
  });
  return (
    <>
      <Head title="Reports" sub="The last 8 weeks, counted from finished visits"><a className={button("line")} href="/panel/reports/download">Download as CSV</a></Head>
      {!at.length ? <div className="card px-6"><Empty title="Nothing to count yet">Your numbers start with your first finished visit.</Empty></div> : (
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <Section title="Takings by week"><Columns label="Takings by week" items={weeks} /><p className="text-sm text-muted">The week of {dayMonth(weeks[7].key)} is still running.</p></Section>
          <Section title="When the chairs are full">
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="How full each hour is">
              <table className="w-full min-w-[480px] border-separate border-spacing-1 text-xs">
                <thead><tr><td />{hours.map((h) => <th key={h} scope="col" className="font-medium text-muted">{clock(h * 60).split(":")[0]}</th>)}</tr></thead>
                <tbody>{heat.map((d) => <tr key={d.w}><th scope="row" className="pr-2 text-left text-sm font-semibold">{d.name.slice(0, 3)}</th>{d.cells.map((c) => { const i = c.share === null ? 0 : Math.min(5, Math.floor(c.share * 6)); return <td key={c.h} title={c.share === null ? "Closed" : `${d.name} ${clock(c.h * 60)}: ${Math.round(c.share * 100)}% filled`} className={`h-9 rounded text-center font-semibold tabular-nums ${c.share === null ? "hatch" : ""}`} style={c.share === null ? undefined : { background: STEPS[i], color: i > 3 ? "#fff" : "#151715" }}>{c.share === null ? "" : Math.round(c.share * 100)}</td>; })}</tr>)}</tbody>
              </table>
            </div>
            <p className="text-sm text-muted">Percent of working time booked, hour by hour.</p>
          </Section>
          <Section title="Best earners"><Rows items={earners} /></Section>
          <Section title="Where bookings came from"><Table label="Where bookings came from" min={340} rows={sources} columns={[{ head: "Source", cell: (s) => s.name }, { head: "Visits", right: true, cell: (s) => s.n }, { head: "Share", right: true, cell: (s) => `${Math.round((s.n / at.length) * 100)}%` }]} /></Section>
        </div>
      )}
      {said.length > 0 && (
        <Section title="Latest reviews">
          <ul className="grid gap-x-8 lg:grid-cols-2">
            {said.map(({ r, name, title }) => (
              <li key={r.id} className="flex flex-col gap-1.5 border-t border-line py-4">
                <div className="flex justify-between gap-3"><strong className="font-semibold">{name || "A customer"}, {r.rating} out of 5</strong>{r.status !== "live" && <Tag tone="warn">{r.status === "reported" ? "Reported" : "Taken down"}</Tag>}</div>
                <p>{r.body || r.tags.join(", ") || "No words, just stars."}</p>
                {r.photo && <span className="relative block h-[180px] w-[150px] overflow-hidden rounded-xl"><Photo src={r.photo} alt={`Photo from ${name?.split(" ")[0] || "a customer"}`} sizes="150px" /></span>}
                <span className="text-sm text-muted">{title}, {dayMonth(toLocal(r.createdAt, salon.timezone).date)}</span>
                {r.status === "live" && <details><summary className="py-1 text-sm font-semibold text-muted">Report it</summary><ActionForm action={reportReview} label="Report this review" className="flex flex-col items-start gap-3 pt-2"><input type="hidden" name="id" value={r.id} /><Label label="What’s wrong with it?" className="w-full"><input name="reason" className="field" required minLength={5} maxLength={300} /></Label><Submit kind="line">Send report</Submit></ActionForm></details>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
