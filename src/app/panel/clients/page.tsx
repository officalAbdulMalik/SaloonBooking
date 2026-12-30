import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, ne } from "drizzle-orm";
import { addClient, chatWith, saveNotes } from "@/actions/panel";
import { STATUS } from "@/components/booking-bits";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Avatar, Button, button, Empty, Label, LinkButton, Table, Tag } from "@/components/ui";
import { getDb } from "@/db";
import { bookings } from "@/db/schema";
import { requireSalon } from "@/lib/auth";
import { findUser } from "@/lib/booking";
import { clientRows, nowIn, standing } from "@/lib/panel";
import { daysBetween, dayMonth, money, toLocal } from "@/lib/time";

export const metadata: Metadata = { title: "Clients" };
const SHOW = ["All", "New", "Regular", "Due a visit", "Drifting"];
const TONE = { New: "ink", Regular: "ok", "Due a visit": "warn", Drifting: "quiet" } as const;
const PAGE = 25;

export default async function Clients({ searchParams }: PageProps<"/panel/clients">) {
  const { salon } = await requireSalon();
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim().toLowerCase();
  const show = SHOW.includes(String(sp.show)) ? String(sp.show) : "All";
  const today = nowIn(salon).date;
  const all = (await clientRows(salon)).map((c) => ({ ...c, is: standing(c) }));
  const rows = all.filter((c) => (show === "All" || c.is === show) && (!q || [c.name, c.phone, c.email].some((x) => x.toLowerCase().includes(q))));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), Math.max(1, Math.ceil(rows.length / PAGE)));
  const link = (x: Record<string, string>) => `/panel/clients?${new URLSearchParams({ ...(q && { q }), ...(show !== "All" && { show }), ...x })}`;
  const sel = all.find((c) => c.id === sp.id) ?? (sp.add ? undefined : rows[0]);
  const db = await getDb();
  const [history, person] = sel ? await Promise.all([db.select().from(bookings).where(and(eq(bookings.clientId, sel.id), eq(bookings.salonId, salon.id), ne(bookings.status, "unpaid"))).orderBy(desc(bookings.startsAt)).limit(6), sel.userId ? findUser(db, sel.userId) : undefined]) : [[], undefined];
  const day = (d: Date) => { const l = toLocal(d, salon.timezone).date; return l === today ? "Today" : daysBetween(l, today) > 300 ? `${dayMonth(l)} ${l.slice(0, 4)}` : dayMonth(l); };
  const hair = person ? [["Hair", person.hair.type], ["Last colour", person.hair.lastColour], ["Patch test", person.hair.patchTest], ["Allergies", person.hair.allergies], ["In the chair", person.hair.chair]].filter(([, v]) => v) : [];
  return (
    <>
      <Head title="Clients"><LinkButton href="/panel/clients?add=1" icon="plus">Add client</LinkButton></Head>
      <div className="flex flex-wrap gap-2">
        <form action="/panel/clients" className="flex flex-[1_1_300px] gap-2">{show !== "All" && <input type="hidden" name="show" value={show} />}<input name="q" type="search" aria-label="Search clients" placeholder="Name, phone or email" defaultValue={q} className="field h-11" /><Button type="submit" kind="line">Search</Button></form>
        <div className="noscroll flex gap-2 overflow-x-auto">{SHOW.map((s) => <Link key={s} aria-current={s === show ? "true" : undefined} className={button(s === show ? "solid" : "line", "flex-none px-4")} href={`/panel/clients?${new URLSearchParams({ ...(q && { q }), ...(s !== "All" && { show: s }) })}`}>{s}</Link>)}</div>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_380px]">
        <section className="card min-w-0 px-3 py-2">
          {rows.length ? (
            <Table label="Clients" min={620} rows={rows.slice((page - 1) * PAGE, page * PAGE)} columns={[
              { head: "Client", width: "38%", cell: (c) => <Link href={link({ id: c.id, page: String(page) })} scroll={false} aria-current={c.id === sel?.id ? "true" : undefined} className="flex min-h-11 items-center gap-3 underline-offset-4 hover:underline aria-[current=true]:underline"><Avatar name={c.name} size={36} />{c.name}</Link> },
              { head: "Last or next visit", cell: (c) => (c.next ? `Next ${day(c.next).toLowerCase() === "today" ? "today" : day(c.next)}` : c.last ? day(c.last) : "None yet") },
              { head: "Visits", right: true, cell: (c) => c.visits },
              { head: "Spent", right: true, cell: (c) => money(c.spent) },
              { head: "Status", cell: (c) => <Tag tone={TONE[c.is]}>{c.is}</Tag> },
            ]} />
          ) : <div className="px-3"><Empty title="Nobody matches">Try part of a name, or show everyone.</Empty></div>}
          {rows.length > PAGE && <div className="flex items-center justify-between gap-3 border-t border-line p-3 text-[15px] text-muted"><span>{(page - 1) * PAGE + 1} to {Math.min(page * PAGE, rows.length)} of {rows.length}</span><span className="flex gap-2">{page > 1 && <LinkButton kind="line" href={link({ page: String(page - 1) })}>Back</LinkButton>}{page * PAGE < rows.length && <LinkButton kind="line" href={link({ page: String(page + 1) })}>More</LinkButton>}</span></div>}
        </section>
        <aside className={`card flex flex-col gap-5 p-6 ${sp.id || sp.add ? "max-xl:order-first" : ""}`}>
          {sp.add || !sel ? (
            <><h2 className="text-2xl">Add a client</h2><ActionForm action={addClient} label="Add a client"><Label label="Name"><input name="name" className="field" required minLength={2} maxLength={80} /></Label><Label label="Phone"><input name="phone" type="tel" className="field" maxLength={30} /></Label><Label label="Email"><input name="email" type="email" className="field" maxLength={200} /></Label><Submit>Add client</Submit></ActionForm></>
          ) : (
            <>
              <div className="flex items-center gap-4"><Avatar name={sel.name} photo={person?.photo} size={60} /><div className="min-w-0"><h2 className="text-2xl">{sel.name}</h2><p className="break-words text-[15px] text-muted">{[sel.phone, sel.email].filter(Boolean).join(", ") || "No contact details"}</p></div></div>
              {sel.missed > 0 && <p className="rounded-lg bg-warn px-4 py-2.5 text-[15px] text-warnink">Missed {sel.missed} {sel.missed === 1 ? "visit" : "visits"}</p>}
              {hair.length > 0 && <dl className="flex flex-col">{hair.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-t border-line py-2"><dt className="text-muted">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl>}
              <ActionForm key={sel.id} action={saveNotes} label="Notes" className="flex flex-col gap-3"><input type="hidden" name="id" value={sel.id} /><Label label="Formula and notes" hint="Only your salon sees this"><textarea name="notes" rows={4} maxLength={4000} defaultValue={sel.notes} placeholder="Write the mix, timing and what to do next time" className="field h-auto py-3" /></Label><Submit kind="line" className="self-start">Save notes</Submit></ActionForm>
              {history.length > 0 && <div><h3 className="mb-1.5 text-lg">Visits</h3><ul>{history.map((b) => <li key={b.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5 text-[15px]"><Link href={`/panel/calendar?date=${toLocal(b.startsAt, salon.timezone).date}&sel=${b.ref}`} className="min-w-0 underline-offset-4 hover:underline"><strong className="block font-semibold">{b.title}</strong><span className="text-muted">{day(b.startsAt)}, {money(b.totalCents)}</span></Link><Tag tone={STATUS[b.status][1]}>{STATUS[b.status][0]}</Tag></li>)}</ul></div>}
              {sel.userId && <form action={chatWith}><input type="hidden" name="client" value={sel.id} /><Submit kind="line" icon="chat" className="w-full">Message {sel.name.split(" ")[0]}</Submit></form>}
              <LinkButton href={`/panel/new?client=${sel.id}${history[0] ? `&services=${history[0].serviceIds.join(",")}` : ""}`}>Book again</LinkButton>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
