import type { Metadata } from "next";
import Link from "next/link";
import { removeService } from "@/actions/panel";
import { Key } from "@/components/ribbon";
import { ServiceForm } from "@/components/service-form";
import { Head } from "@/components/shell";
import { Submit } from "@/components/submit";
import { Empty, LinkButton, Table } from "@/components/ui";
import { getDb } from "@/db";
import type { Service } from "@/db/schema";
import { requireSalon } from "@/lib/auth";
import { CATEGORIES } from "@/lib/looks";
import { loadChairs, loadServices } from "@/lib/schedule";
import { length, money } from "@/lib/time";

export const metadata: Metadata = { title: "Services and prices" };

const Phases = ({ s }: { s: Service }) => (
  <span className="flex h-5 gap-[3px]" role="img" aria-label={s.developMin ? `${s.applyMin} minutes hands-on, ${s.developMin} developing, ${s.finishMin} to finish` : `${s.applyMin + s.finishMin} minutes hands-on`}>
    {[[s.applyMin, false], [s.developMin, true], [s.finishMin, false]].map(([m, dev], i) => Boolean(m) && <span key={i} title={`${m} min ${dev ? "developing" : "hands-on"}`} style={{ width: Number(m) * 1.1 }} className={`rounded ${dev ? "border border-dashed border-dash bg-sand" : "bg-[#9db3a8]"}`} />)}
  </span>
);

export default async function Services({ searchParams }: PageProps<"/panel/services">) {
  const { salon } = await requireSalon();
  const { id, add } = await searchParams;
  const db = await getDb();
  const [menu, chairs] = await Promise.all([loadServices(db, [salon.id]), loadChairs(db, [salon.id])]);
  const sel = add ? undefined : (menu.find((s) => s.id === id) ?? menu[0]);
  return (
    <>
      <Head title="Services and prices"><LinkButton href="/panel/services?add=1" icon="plus">Add service</LinkButton></Head>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="card min-w-0 px-3 py-2">
            {menu.length ? (
              <Table label="Services" min={680} rows={menu} columns={[
                { head: "Service", width: "24%", cell: (s) => <Link href={`/panel/services?id=${s.id}`} scroll={false} aria-current={s.id === sel?.id ? "true" : undefined} className="flex min-h-11 items-center underline-offset-4 hover:underline aria-[current=true]:underline">{s.name}</Link> },
                { head: "Group", cell: (s) => s.category },
                { head: "Hands-on and developing time", width: "30%", cell: (s) => <Phases s={s} /> },
                { head: "Length", cell: (s) => length(s.applyMin + s.developMin + s.finishMin) },
                { head: "Price", right: true, cell: (s) => <strong className="font-semibold">{money(s.priceCents)}</strong> },
                { head: "Done by", cell: (s) => { const n = chairs.filter((c) => c.serviceIds.includes(s.id)).length; return n ? `${n} ${n === 1 ? "chair" : "chairs"}` : <span className="font-semibold text-alert">Nobody yet</span>; } },
              ]} />
            ) : <div className="px-3"><Empty title="Your menu is empty">Add your first service on the right.</Empty></div>}
          </section>
          <Key items={[["dev", "Colour developing"]]} />
        </div>
        <aside className="card flex flex-col gap-4 p-6">
          <h2 className="text-2xl">{sel ? sel.name : "Add a service"}</h2>
          <ServiceForm key={sel?.id ?? "new"} service={sel} names={CATEGORIES.map((c) => ({ name: c.name, services: c.services }))} team={chairs.map((c) => ({ id: c.id, name: c.name, photo: c.photo, does: sel ? c.serviceIds.includes(sel.id) : true }))} />
          {sel && <form action={removeService}><input type="hidden" name="id" value={sel.id} /><Submit kind="ghost" className="!px-0 !text-muted" confirm={`Take ${sel.name} off your menu? Visits already booked stay.`}>Take off the menu</Submit></form>}
        </aside>
      </div>
    </>
  );
}
