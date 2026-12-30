import type { Metadata } from "next";
import Link from "next/link";
import { setSalon } from "@/actions/admin";
import { Icon } from "@/components/icon";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Button, button, Empty, LinkButton, Photo, Table, Tag } from "@/components/ui";
import type { SalonStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { salonRows } from "@/lib/admin";
import { HOME_TZ } from "@/lib/market";
import { dayMonthLong, toLocal } from "@/lib/time";

export const metadata: Metadata = { title: "Salons" };
const STATUS: Record<SalonStatus, [string, "ok" | "warn" | "quiet"]> = { waiting: ["Waiting", "warn"], live: ["Live", "ok"], paused: ["Paused", "quiet"], declined: ["Turned down", "quiet"] };
const SHOW = [["all", "All"], ["waiting", "Waiting"], ["live", "Live"], ["paused", "Paused"], ["declined", "Turned down"]];

export default async function Salons({ searchParams }: PageProps<"/admin/salons">) {
  await requireAdmin();
  const sp = await searchParams;
  const show = SHOW.some(([k]) => k === sp.show) ? String(sp.show) : "all";
  const q = String(sp.q ?? "").trim().toLowerCase();
  const all = await salonRows();
  const rows = all.filter((s) => (show === "all" || s.status === show) && (!q || `${s.name} ${s.area}`.toLowerCase().includes(q)));
  const sel = all.find((s) => s.id === sp.id) ?? rows[0];
  const checks: [string, string, boolean][] = sel ? [["Address", sel.address, sel.address.length > 3], ["Services and prices", `${sel.menu} added`, sel.menu > 0], ["Chairs with hours", `${sel.staffed} of ${sel.chairs}`, sel.staffed > 0], ["Owner", sel.owner ? sel.owner.name || sel.owner.email : "Nobody signed in for it yet", Boolean(sel.owner)]] : [];
  const keep = { ...(q && { q }), ...(show !== "all" && { show }) };
  return (
    <>
      <Head title="Salons" />
      <div className="flex flex-wrap gap-2">
        <form action="/admin/salons" className="flex flex-[1_1_300px] gap-2">{show !== "all" && <input type="hidden" name="show" value={show} />}<input name="q" type="search" aria-label="Search salons" placeholder="Salon or area" defaultValue={q} className="field h-11" /><Button type="submit" kind="line">Search</Button></form>
        <div className="noscroll flex gap-2 overflow-x-auto">{SHOW.map(([k, t]) => <Link key={k} href={`/admin/salons?${new URLSearchParams({ ...(q && { q }), ...(k !== "all" && { show: k }) })}`} aria-current={k === show ? "true" : undefined} className={button(k === show ? "solid" : "line", "flex-none px-4")}>{t}</Link>)}</div>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_380px]">
        <section className="card min-w-0 px-3 py-2">
          {rows.length ? <Table label="Salons" min={620} rows={rows} columns={[
            { head: "Salon", width: "40%", cell: (s) => <Link href={`/admin/salons?${new URLSearchParams({ ...keep, id: s.id })}`} scroll={false} aria-current={s.id === sel?.id ? "true" : undefined} className="flex items-center gap-3 underline-offset-4 hover:underline aria-[current=true]:underline"><span className="relative size-11 flex-none overflow-hidden rounded-lg"><Photo src={s.photo} sizes="44px" /></span><span>{s.name}<span className="block text-sm font-normal text-muted">{s.area}</span></span></Link> },
            { head: "Offers", cell: (s) => `${s.categories.slice(0, 2).join(", ")}${s.chairs ? `, ${s.chairs} ${s.chairs === 1 ? "chair" : "chairs"}` : ""}` },
            { head: "Joined", cell: (s) => dayMonthLong(toLocal(s.createdAt, HOME_TZ).date) },
            { head: "Status", cell: (s) => <Tag tone={STATUS[s.status][1]}>{STATUS[s.status][0]}</Tag> },
          ]} /> : <div className="px-3"><Empty title="No salons here" /></div>}
        </section>
        {sel && (
          <aside className={`card flex flex-col gap-5 overflow-hidden ${sp.id ? "max-xl:order-first" : ""}`}>
            <div className="relative h-[170px]"><Photo src={sel.photo} sizes="380px" /></div>
            <div className="flex flex-col gap-5 px-6 pb-6">
              <div className="flex items-start justify-between gap-3"><div><h2 className="text-[26px]">{sel.name}</h2><p className="text-muted">{sel.area}, joined {dayMonthLong(toLocal(sel.createdAt, HOME_TZ).date)}</p></div><Tag tone={STATUS[sel.status][1]}>{STATUS[sel.status][0]}</Tag></div>
              <ul>{checks.map(([t, v, ok]) => <li key={t} className="flex items-center gap-3 border-t border-line py-2.5"><Icon name={ok ? "check" : "clock"} className={ok ? "text-open" : "text-warnink"} /><span className="font-semibold">{t}</span><span className="ml-auto text-right text-[15px] text-muted">{v}</span></li>)}</ul>
              {sel.owner && <p className="break-words text-[15px] text-muted">Contact: <a className="underline underline-offset-4" href={`mailto:${sel.owner.email}`}>{sel.owner.email}</a>{sel.phone && `, ${sel.phone}`}</p>}
              {sel.about && <p className="text-[15px]">{sel.about}</p>}
              {sel.status === "waiting" && <p className="rounded-lg bg-ground px-4 py-3 text-[15px] text-muted">Check their registration and insurance yourself before you approve. The app doesn’t do that for you.</p>}
              <ActionForm key={sel.id + sel.status} action={setSalon} label="Decide on this salon" className="flex flex-wrap gap-2">
                <input type="hidden" name="id" value={sel.id} />
                {sel.status === "waiting" && <><Submit name="to" value="live" className="flex-1" confirm={checks.slice(0, 3).every((c) => c[2]) ? undefined : "This salon isn’t fully set up, so customers may find nothing to book. Approve anyway?"}>Approve salon</Submit><Submit name="to" value="declined" kind="line" confirm={`Turn down ${sel.name}?`}>Turn down</Submit></>}
                {sel.status === "live" && <><LinkButton href={`/salons/${sel.slug}`}>See their page</LinkButton><Submit name="to" value="paused" kind="line" confirm={`Pause ${sel.name}? Customers can’t book until you open it again. Existing bookings stay.`}>Pause salon</Submit></>}
                {(sel.status === "paused" || sel.status === "declined") && <Submit name="to" value="live">Open it again</Submit>}
              </ActionForm>
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
