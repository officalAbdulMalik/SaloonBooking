"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deskBooking } from "@/actions/panel";
import type { Service } from "@/db/schema";
import { partsOf, totalMin } from "@/lib/availability";
import type { OpenDay } from "@/lib/market";
import { clock, length, longDay, money } from "@/lib/time";
import { rangeFor } from "./ribbon";
import { StartTimes, startsOn } from "./start-times";
import { ActionForm, Submit } from "./submit";
import { Avatar, Empty, Label } from "./ui";

type Props = { menu: Service[]; chairs: { id: string; name: string; photo: string | null; serviceIds: string[] }[]; day: OpenDay; people: { id: string; name: string; phone: string }[]; openDeveloping: boolean; today: string; initial: { client: string; stylist: string | null; start: number | null; services: string[] } };

/** Booking someone in at the desk. */
export function DeskForm({ menu, chairs, day, people, openDeveloping, today, initial }: Props) {
  const router = useRouter();
  const [client, setClient] = useState(initial.client);
  const [picked, setPicked] = useState(initial.services);
  const [who, setWho] = useState(initial.stylist ?? "");
  const [at, setAt] = useState(initial.stylist && initial.start !== null ? { who: initial.stylist, start: initial.start } : null);
  const chosen = picked.map((id) => menu.find((s) => s.id === id)!);
  const parts = partsOf(chosen);
  const rows = chairs.filter((c) => picked.length > 0 && (!who || c.id === who) && picked.every((s) => c.serviceIds.includes(s))).map((c) => ({ ...c, starts: startsOn(day, c.id, parts, openDeveloping) }));
  // A gap tapped on the calendar may start between offered times, so fall to the first one at or after it.
  const row = rows.find((r) => r.id === at?.who);
  const start = row && at ? (row.starts.includes(at.start) ? at.start : at.start === initial.start ? row.starts.find((t) => t >= at.start) : undefined) : undefined;
  const range = rangeFor(day.chairs.map((c) => c.hours));
  return (
    <ActionForm action={deskBooking} label="New booking" className="grid items-start gap-5 xl:grid-cols-[1fr_340px]">
      <div className="flex min-w-0 flex-col gap-5">
        <section className="card flex flex-col gap-4 p-5 sm:p-6">
          <h2 className="text-[21px]">Who’s it for?</h2>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Label label="Client" className="sm:col-span-2"><select name="client" className="field" value={client} onChange={(e) => setClient(e.target.value)}><option value="">Someone new</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.phone && `, ${p.phone}`}</option>)}</select></Label>
            {client ? <><input type="hidden" name="name" value="" /><input type="hidden" name="phone" value="" /></> : <><Label label="Name"><input name="name" className="field" required minLength={2} maxLength={80} /></Label><Label label="Phone"><input name="phone" type="tel" className="field" maxLength={30} /></Label></>}
          </div>
        </section>
        <section className="card flex flex-col gap-4 p-5 sm:p-6">
          <h2 className="text-[21px]">What are they having?</h2>
          <div className="flex flex-wrap gap-2">
            {menu.map((s) => <label key={s.id} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-edge px-3.5 text-[15px] font-semibold has-[:checked]:border-open has-[:checked]:bg-pale"><input type="checkbox" checked={picked.includes(s.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} />{s.name}<span className="font-normal text-muted">{length(s.applyMin + s.developMin + s.finishMin)}</span></label>)}
          </div>
        </section>
        <section className="card flex flex-col gap-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-[21px]">When?</h2>
            <div className="flex flex-wrap gap-2.5">
              <Label label="Day"><input type="date" name="date" className="field" value={day.date} min={today} required onChange={(e) => e.target.value >= today && router.replace(`/panel/new?${new URLSearchParams({ date: e.target.value, services: picked.join(","), client, stylist: who })}`, { scroll: false })} /></Label>
              <Label label="Chair"><select className="field" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Anyone</option>{chairs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Label>
            </div>
          </div>
          {!picked.length ? <p className="text-muted">Add a service and the times that fit appear here.</p> : !rows.length ? <Empty title="Nobody free does all of that">Try another chair, or take a service off.</Empty> : rows.map((r) => (
            <div key={r.id} className="flex flex-col gap-2 border-t border-line pt-4"><span className="flex items-center gap-2 font-semibold"><Avatar name={r.name} photo={r.photo} size={30} />{r.name}</span><StartTimes who={r.name} starts={r.starts} parts={parts} range={range} chosen={at?.who === r.id && start !== undefined ? start : null} onPick={(t) => setAt({ who: r.id, start: t })} /></div>
          ))}
        </section>
      </div>
      <aside className="card flex flex-col gap-4 p-6 xl:sticky xl:top-6">
        <input type="hidden" name="services" value={picked.join(",")} /><input type="hidden" name="stylist" value={at?.who ?? ""} /><input type="hidden" name="start" value={start ?? ""} />
        <div><span className="font-semibold text-deep">{longDay(day.date)}</span><h2 className="mt-1 text-[28px] tabular-nums">{start === undefined ? "Pick a start time" : `${clock(start)} to ${clock(start + totalMin(parts))}`}</h2></div>
        <div className="flex flex-col gap-2 border-t border-line pt-3.5">{chosen.map((s) => <div key={s.id} className="flex justify-between gap-3"><span>{s.name}</span><span>{money(s.priceCents)}</span></div>)}<div className="flex justify-between text-lg font-bold"><span>Total</span><span>{money(chosen.reduce((n, s) => n + s.priceCents, 0))}</span></div></div>
        <Label label="Note"><textarea name="note" rows={2} maxLength={500} className="field h-auto py-3" /></Label>
        <Submit disabled={start === undefined} busy="Booking…" className="min-h-[50px]">Book them in</Submit>
      </aside>
    </ActionForm>
  );
}
