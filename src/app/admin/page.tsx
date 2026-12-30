import { Columns } from "@/components/bars";
import { Head } from "@/components/shell";
import { Empty, LinkButton, Section, Stats, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { fortnight, todo } from "@/lib/admin";
import { money } from "@/lib/time";

export default async function Overview() {
  await requireAdmin();
  const [f, t] = await Promise.all([fortnight(), todo()]);
  const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const jobs = [
    [t.salons, some(t.salons, "salon", "salons") + " waiting for approval", "Review", "/admin/salons?show=waiting"],
    [t.reviews, some(t.reviews, "review", "reviews") + " reported", "Read", "/admin/reviews"],
    [t.messages, some(t.messages, "message", "messages") + " to answer", "Open", "/admin/messages"],
  ].filter(([n]) => n) as [number, string, string, string][];
  return (
    <>
      <Head title="Overview" sub="The last 14 days" />
      <Stats items={[["Visits", f.visits.toLocaleString("en-US")], ["Live salons", f.live], ["No-show rate", `${(f.missed * 100).toFixed(1)}%`], ["Booking value", money(Math.round(f.cents / 100) * 100)]]} />
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <Section title="Visits by day"><Columns label="Visits by day" items={f.days} height={220} /></Section>
        <Section title="Waiting on you">{jobs.length ? <ul>{jobs.map(([, text, act, href]) => <li key={href} className="flex items-center gap-3 border-t border-line py-3.5"><strong className="flex-1 font-semibold">{text}</strong><LinkButton kind="line" href={href}>{act}</LinkButton></li>)}</ul> : <Empty title="All clear" />}</Section>
      </div>
      <Section title="How full each area is" right={<span className="text-[15px] text-muted">Areas near the top could use more salons</span>}>
        <Table label="Areas" min={560} rows={f.areas} columns={[
          { head: "Area", width: "26%", cell: (a) => a.area },
          { head: "Salons", right: true, cell: (a) => a.salons },
          { head: "Visits", right: true, cell: (a) => a.visits },
          { head: "Chair time filled", width: "42%", cell: (a) => <span className="flex items-center gap-3"><span className="block h-2.5 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-open" style={{ width: `${a.share * 100}%` }} /></span><strong className="w-11 text-right font-semibold">{Math.round(a.share * 100)}%</strong></span> },
        ]} />
      </Section>
    </>
  );
}
