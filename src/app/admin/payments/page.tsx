import type { Metadata } from "next";
import { Head } from "@/components/shell";
import { button, Button, Empty, LinkButton, Photo, Section, Stats, Table, Tag } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { paymentsOn } from "@/lib/env";
import { depositRows, monthRows } from "@/lib/admin";
import { HOME_TZ } from "@/lib/market";
import { dayMonthLong, money, toLocal, today } from "@/lib/time";

export const metadata: Metadata = { title: "Payments" };

export default async function Payments({ searchParams }: PageProps<"/admin/payments">) {
  await requireAdmin();
  const q = String((await searchParams).month ?? "");
  const now = today(HOME_TZ).slice(0, 7);
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(q) && q <= now ? q : now;
  const { rows, fee } = await monthRows(month);
  const deposits = await depositRows(month);
  const SAY = { open: ["Being paid", "warn"], paid: ["Paid", "ok"], expired: ["Not paid", "quiet"], refund_due: ["Refund on its way", "warn"], refunded: ["Refunded", "quiet"] } as const;
  const sum = (k: "cents" | "due" | "visits") => rows.reduce((n, r) => n + r[k], 0);
  return (
    <>
      <Head title="Payments and fees"><form action="/admin/payments" className="flex gap-2"><input type="month" name="month" aria-label="Month" max={now} defaultValue={month} className="field h-11 w-auto" /><Button type="submit" kind="line">Show</Button></form><a className={button("line")} href={`/admin/payments/download?month=${month}`}>Download as CSV</a></Head>
      <p className="rounded-xl bg-sand px-5 py-4">{paymentsOn() ? "Customers pay at the salon, apart from deposits, visits paid in full online and tips, which Stripe pays straight to the salon." : "Customers pay at the salon for now, so nothing passes through SaloonBooking."} You bill your fee separately. This is what each salon would owe you at your current fee of <strong className="font-semibold">{fee}%</strong>.</p>
      <Stats items={[["Finished visits", sum("visits").toLocaleString("en-US")], ["Value of visits", money(sum("cents"))], ["Your fee", money(sum("due"))], ["Salons", rows.length]]} />
      <section className="card min-w-0 px-3 py-2">
        {rows.length ? <Table label="Fees by salon" min={640} rows={rows} columns={[
          { head: "Salon", width: "40%", cell: (r) => <span className="flex items-center gap-3"><span className="relative size-11 flex-none overflow-hidden rounded-lg"><Photo src={r.photo} sizes="44px" /></span><span>{r.name}<span className="block text-sm font-normal text-muted">{r.area}</span></span></span> },
          { head: "Finished visits", right: true, cell: (r) => r.visits },
          { head: "Value", right: true, cell: (r) => money(r.cents) },
          { head: "Your fee", right: true, cell: (r) => <strong className="font-semibold">{money(r.due)}</strong> },
        ]} /> : <div className="px-3"><Empty title="No finished visits that month" /></div>}
      </section>
      {deposits.length > 0 && <Section title="Card payments"><Table label="Card payments" min={640} rows={deposits} columns={[
        { head: "Booking", cell: (d) => d.ref },
        { head: "For", cell: (d) => d.kind },
        { head: "Salon", cell: (d) => d.salon },
        { head: "Date", cell: (d) => dayMonthLong(toLocal(d.createdAt, HOME_TZ).date) },
        { head: "Amount", right: true, cell: (d) => money(d.cents) },
        { head: "Status", cell: (d) => <Tag tone={SAY[d.status][1]}>{d.back ? `${money(d.back)} ${d.status === "refunded" ? "refunded" : "going back"}` : SAY[d.status][0]}</Tag> },
      ]} /></Section>}
      <div><LinkButton kind="line" href="/admin/settings">Change the fee</LinkButton></div>
    </>
  );
}
