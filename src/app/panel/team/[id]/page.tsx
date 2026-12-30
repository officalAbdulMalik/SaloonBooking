import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { removeStylist, saveStylist } from "@/actions/panel";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Label, LinkButton } from "@/components/ui";
import { getDb } from "@/db";
import { requireSalon } from "@/lib/auth";
import { loadChairs, loadServices } from "@/lib/schedule";

export const metadata: Metadata = { title: "Edit a chair" };
const DAYS = [[1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"], [6, "Saturday"], [0, "Sunday"]] as const;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export default async function Chair({ params }: PageProps<"/panel/team/[id]">) {
  const { salon } = await requireSalon();
  const { id } = await params;
  const db = await getDb();
  const [chairs, menu] = await Promise.all([loadChairs(db, [salon.id]), loadServices(db, [salon.id])]);
  const c = chairs.find((x) => x.id === id);
  if (!c && id !== "new") notFound();
  return (
    <>
      <Head title={c?.name ?? "Add someone"}><LinkButton kind="ghost" href="/panel/team">Back to team</LinkButton></Head>
      <ActionForm action={saveStylist} label="Chair details" className="grid max-w-[1000px] items-start gap-5 lg:grid-cols-2">
        <input type="hidden" name="id" value={c?.id ?? ""} />
        <div className="flex flex-col gap-5">
          <section className="card grid gap-4 p-6">
            <Label label="Name"><input name="name" className="field" defaultValue={c?.name} required minLength={2} maxLength={80} /></Label>
            <Label label="What they’re known for"><input name="title" className="field" defaultValue={c?.title} placeholder="Colour and curls" maxLength={80} /></Label>
            <Label label="Their share of services, %"><input name="share" type="number" inputMode="numeric" min={0} max={100} className="field" defaultValue={c?.commissionPct ?? 45} required /></Label>
          </section>
          <fieldset className="card p-6">
            <legend className="float-left mb-3 text-[21px] font-semibold tracking-tight">Services</legend>
            <div className="clear-both grid gap-x-5 sm:grid-cols-2">{menu.map((s) => <label key={s.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="does" value={s.id} defaultChecked={c ? c.serviceIds.includes(s.id) : true} />{s.name}</label>)}</div>
            {!menu.length && <p className="clear-both text-muted">Add services first, then tick what they do.</p>}
          </fieldset>
        </div>
        <fieldset className="card p-6">
          <legend className="float-left mb-3 text-[21px] font-semibold tracking-tight">Usual hours</legend>
          <div className="clear-both">
            {DAYS.map(([w, name]) => {
              const h = c?.hours[w];
              return (
                <div key={w} className="group flex flex-wrap items-center gap-2.5 border-t border-line py-2">
                  <label className="flex min-h-11 w-[130px] items-center gap-3 font-semibold"><input type="checkbox" name={`on${w}`} defaultChecked={c ? Boolean(h) : w > 0 && w < 6} />{name}</label>
                  <span className="flex items-center gap-2 group-has-[input[type=checkbox]:not(:checked)]:invisible"><input type="time" name={`from${w}`} aria-label={`${name}, from`} step={300} defaultValue={hhmm(h?.start ?? 540)} className="field w-[128px]" />to<input type="time" name={`to${w}`} aria-label={`${name}, until`} step={300} defaultValue={hhmm(h?.end ?? 1080)} className="field w-[128px]" /></span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-muted">Visits already booked stay where they are.</p>
        </fieldset>
        <Submit className="min-h-[50px] justify-self-start lg:col-span-2">{c ? "Save changes" : "Add to the team"}</Submit>
      </ActionForm>
      {c && <ActionForm action={removeStylist} label="Remove from team"><input type="hidden" name="id" value={c.id} /><Submit kind="ghost" className="self-start !px-0 !text-muted" confirm={`Remove ${c.name} from the team? Past visits stay in your reports.`}>Remove from the team</Submit></ActionForm>}
    </>
  );
}
