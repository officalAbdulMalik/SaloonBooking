import type { Metadata } from "next";
import Link from "next/link";
import { setCustomer } from "@/actions/admin";
import { STATUS } from "@/components/booking-bits";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Avatar, Button, button, Empty, LinkButton, Table, Tag } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { customerRows } from "@/lib/admin";
import { HOME_TZ } from "@/lib/market";
import { visits } from "@/lib/people";
import { dayMonth, toLocal } from "@/lib/time";

export const metadata: Metadata = { title: "Customers" };
const SHOW = ["All", "Missed visits", "Paused"];
const PAGE = 25;
/** Three or more missed or cancelled late, and at least one visit in ten. */
const unreliable = (c: { n: number; missed: number; late: number }) => c.missed + c.late > 2 && (c.missed + c.late) * 10 >= c.n;

export default async function Customers({ searchParams }: PageProps<"/admin/customers">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim().toLowerCase();
  const show = SHOW.includes(String(sp.show)) ? String(sp.show) : "All";
  const all = await customerRows();
  const rows = all.filter((c) => (show === "All" || (show === "Paused" ? c.paused : unreliable(c))) && (!q || [c.name, c.email, c.phone].some((x) => x.toLowerCase().includes(q))));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), Math.max(1, Math.ceil(rows.length / PAGE)));
  const link = (x: Record<string, string>) => `/admin/customers?${new URLSearchParams({ ...(q && { q }), ...(show !== "All" && { show }), ...x })}`;
  const sel = all.find((c) => c.id === sp.id) ?? rows[0];
  const history = sel ? (await visits(sel.id)).slice(0, 6) : [];
  const day = (d: Date) => dayMonth(toLocal(d, HOME_TZ).date);
  return (
    <>
      <Head title="Customers" sub={`${all.length} ${all.length === 1 ? "account" : "accounts"}`} />
      <div className="flex flex-wrap gap-2">
        <form action="/admin/customers" className="flex flex-[1_1_300px] gap-2">{show !== "All" && <input type="hidden" name="show" value={show} />}<input name="q" type="search" aria-label="Search customers" placeholder="Name, phone or email" defaultValue={q} className="field h-11" /><Button type="submit" kind="line">Search</Button></form>
        <div className="flex gap-2">{SHOW.map((s) => <Link key={s} href={`/admin/customers?${new URLSearchParams({ ...(q && { q }), ...(s !== "All" && { show: s }) })}`} aria-current={s === show ? "true" : undefined} className={button(s === show ? "solid" : "line", "px-4")}>{s}</Link>)}</div>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_380px]">
        <section className="card min-w-0 px-3 py-2">
          {rows.length ? <Table label="Customers" min={660} rows={rows.slice((page - 1) * PAGE, page * PAGE)} columns={[
            { head: "Customer", width: "36%", cell: (c) => <Link href={link({ id: c.id, page: String(page) })} scroll={false} aria-current={c.id === sel?.id ? "true" : undefined} className="flex min-h-11 items-center gap-3 underline-offset-4 hover:underline aria-[current=true]:underline"><Avatar name={c.name || c.email} photo={c.photo} size={36} /><span className="min-w-0">{c.name || c.email}<span className="block text-sm font-normal text-muted">{c.area}</span></span></Link> },
            { head: "Bookings", right: true, cell: (c) => c.n },
            { head: "Missed", right: true, cell: (c) => c.missed },
            { head: "Cancelled late", right: true, cell: (c) => c.late },
            { head: "Last visit", cell: (c) => (c.last ? day(c.last) : "None yet") },
            { head: "Status", cell: (c) => (c.paused ? <Tag>Paused</Tag> : unreliable(c) ? <Tag tone="warn">Missed visits</Tag> : <Tag tone="ok">Active</Tag>) },
          ]} /> : <div className="px-3"><Empty title="Nobody matches" /></div>}
          {rows.length > PAGE && <div className="flex items-center justify-between gap-3 border-t border-line p-3 text-[15px] text-muted"><span>{(page - 1) * PAGE + 1} to {Math.min(page * PAGE, rows.length)} of {rows.length}</span><span className="flex gap-2">{page > 1 && <LinkButton kind="line" href={link({ page: String(page - 1) })}>Back</LinkButton>}{page * PAGE < rows.length && <LinkButton kind="line" href={link({ page: String(page + 1) })}>More</LinkButton>}</span></div>}
        </section>
        {sel && (
          <aside className={`card flex flex-col gap-5 p-6 ${sp.id ? "max-xl:order-first" : ""}`}>
            <div className="flex items-center gap-4"><Avatar name={sel.name || sel.email} photo={sel.photo} size={60} /><div className="min-w-0"><h2 className="break-words text-[26px]">{sel.name || "No name yet"}</h2><a href={`mailto:${sel.email}`} className="break-words text-[15px] text-muted underline underline-offset-4">{sel.email}</a><p className="text-[15px] text-muted">Joined {day(sel.createdAt)}</p></div></div>
            {sel.missed + sel.late > 0 && <p className="rounded-lg bg-warn px-4 py-2.5 text-[15px] text-warnink">{sel.missed} missed, {sel.late} cancelled late</p>}
            {history.length > 0 && <ul>{history.map(({ booking: b, salon }) => <li key={b.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5 text-[15px]"><span><strong className="block font-semibold">{b.title}</strong><span className="text-muted">{salon.name}, {day(b.startsAt)}</span></span><Tag tone={STATUS[b.status][1]}>{b.lateCancel ? "Late cancel" : STATUS[b.status][0]}</Tag></li>)}</ul>}
            <ActionForm key={sel.id + sel.paused} action={setCustomer} label="Change this account"><input type="hidden" name="id" value={sel.id} />{sel.paused ? <Submit name="to" value="open">Open account again</Submit> : <Submit name="to" value="paused" kind="line" confirm="Pause this account? They won’t be able to make new bookings.">Pause account</Submit>}</ActionForm>
          </aside>
        )}
      </div>
    </>
  );
}
