import type { Metadata } from "next";
import { and, eq, sql } from "drizzle-orm";
import { Icon, type IconName } from "@/components/icon";
import { Head } from "@/components/shell";
import { Section, Table } from "@/components/ui";
import { getDb } from "@/db";
import { salons, services } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { CATEGORIES } from "@/lib/looks";
import { length, money } from "@/lib/time";

export const metadata: Metadata = { title: "Categories" };

export default async function Categories() {
  await requireAdmin();
  const rows = await (await getDb())
    .select({ name: services.name, category: services.category, salons: sql<number>`count(distinct ${services.salonId})::int`, low: sql<number>`min(${services.priceCents})::int`, high: sql<number>`max(${services.priceCents})::int`, min: sql<number>`(percentile_disc(0.5) within group (order by ${services.applyMin} + ${services.developMin} + ${services.finishMin}))::int` })
    .from(services)
    .innerJoin(salons, eq(salons.id, services.salonId))
    .where(and(eq(services.active, true), eq(salons.status, "live")))
    .groupBy(services.name, services.category);
  const known = new Set(CATEGORIES.flatMap((c) => c.services));
  const own = rows.filter((r) => !known.has(r.name)).map((r) => ({ ...r, id: r.category + r.name }));
  return (
    <>
      <Head title="Categories and services" sub="The names salons are offered when they build a menu" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {CATEGORIES.map((c) => (
          <Section key={c.name} title={c.name} right={<Icon name={c.icon as IconName} size={24} />}>
            <ul>{c.services.map((s) => { const r = rows.find((x) => x.name === s && x.category === c.name); return <li key={s} className="flex justify-between gap-4 border-t border-line py-2.5"><strong className="font-semibold">{s}</strong><span className="text-right text-[15px] text-muted">{r ? `${r.salons} ${r.salons === 1 ? "salon" : "salons"}, usually ${length(r.min)}, ${r.low === r.high ? money(r.low) : `${money(r.low)} to ${money(r.high)}`}` : "No salon yet"}</span></li>; })}</ul>
          </Section>
        ))}
      </div>
      {own.length > 0 && <Section title="Names salons made up themselves"><Table label="Other services" min={480} rows={own} columns={[{ head: "Service", cell: (r) => r.name }, { head: "Group", cell: (r) => r.category }, { head: "Salons", right: true, cell: (r) => r.salons }]} /></Section>}
    </>
  );
}
