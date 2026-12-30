"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { book, joinWaitlist } from "@/actions/customer";
import type { Salon, Service } from "@/db/schema";
import { depositFor, partsOf, totalMin } from "@/lib/availability";
import type { OpenDay } from "@/lib/market";
import { clock, length, longDay, money, shortDay } from "@/lib/time";
import { Icon } from "./icon";
import { rangeFor } from "./ribbon";
import { StartTimes, startsOn, Timeline } from "./start-times";
import { ActionForm, Submit } from "./submit";
import { Avatar, Button, Label } from "./ui";
import { WindowSlider } from "./window-slider";

type ChairInfo = { id: string; name: string; title: string; photo: string | null; serviceIds: string[] };
type Props = {
  salon: { slug: string; name: string; address: string; cancelHours: number; openDeveloping: boolean; autoConfirm: boolean; depositRule: Salon["depositRule"]; depositCents: number };
  menu: Service[];
  chairs: ChairInfo[];
  days: OpenDay[];
  last: string;
  me: { name: string; phone: string } | null;
  initial: { services: string[]; date: string; start: number | null; stylist: string | null; confirm: boolean };
  viaLink: boolean;
};

export function BookBoard({ salon, menu, chairs, days, last, me, initial, viaLink }: Props) {
  const router = useRouter();
  const [picked, setPicked] = useState(initial.services);
  const [date, setDate] = useState(initial.date);
  const [at, setAt] = useState<{ who: string; start: number } | null>(() => {
    if (initial.start === null) return null;
    const parts = partsOf(menu.filter((s) => initial.services.includes(s.id)));
    const day = days.find((d) => d.date === initial.date);
    const who = chairs.find((c) => (!initial.stylist || c.id === initial.stylist) && initial.services.every((s) => c.serviceIds.includes(s)) && startsOn(day, c.id, parts, salon.openDeveloping).includes(initial.start!));
    return who ? { who: who.id, start: initial.start } : null;
  });
  const [all, setAll] = useState(false);
  const [confirming, setConfirming] = useState(initial.confirm);

  const chosen = picked.map((id) => menu.find((s) => s.id === id)!);
  const parts = partsOf(chosen);
  const minutes = totalMin(parts);
  const total = chosen.reduce((n, s) => n + s.priceCents, 0);
  const deposit = depositFor(salon, minutes, total);
  const choice = deposit > 0 && deposit < total;
  const day = days.find((d) => d.date === date);
  const rows = chairs
    .filter((c) => picked.length > 0 && picked.every((s) => c.serviceIds.includes(s)))
    .map((c) => ({ ...c, starts: startsOn(day, c.id, parts, salon.openDeveloping) }));
  const range = rangeFor(day?.chairs.map((c) => c.hours) ?? []);
  const mine = at && rows.find((r) => r.id === at.who && r.starts.includes(at.start)) ? at : null;
  const who = chairs.find((c) => c.id === mine?.who);
  const none = picked.length > 0 && rows.every((r) => !r.starts.length);
  const here = `/salons/${salon.slug}/book?${new URLSearchParams({ services: picked.join(","), date, ...(mine ? { start: String(mine.start), stylist: mine.who } : {}), ...(viaLink ? { via: "link" } : {}) })}`;

  const next = () => {
    if (!me) router.push(`/sign-in?next=${encodeURIComponent(`${here}&confirm=1`)}`);
    else { setConfirming(true); window.scrollTo({ top: 0 }); }
  };
  const lines = (
    <div className="flex flex-col gap-2 border-t border-line pt-4">
      {chosen.map((s) => <div key={s.id} className="flex justify-between gap-3"><span>{s.name}</span><span>{money(s.priceCents)}</span></div>)}
      <div className="mt-1 flex justify-between gap-3 text-xl font-bold"><span>{minutes ? length(minutes) : "Nothing added"}</span><span>{money(total)}</span></div>
    </div>
  );

  if (confirming && mine && who && me)
    return (
      <div className="flex flex-col gap-3">
        <button type="button" onClick={() => setConfirming(false)} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-semibold text-muted hover:text-ink"><Icon name="left" size={18} />Change time</button>
        <ActionForm action={book} label="Confirm your booking" className="grid items-start gap-10 lg:grid-cols-[1fr_380px]">
          <div className="flex flex-col gap-8">
            <h1 className="text-[clamp(32px,4vw,44px)]">Check it and book</h1>
            <input type="hidden" name="salon" value={salon.slug} />
            <input type="hidden" name="services" value={picked.join(",")} />
            <input type="hidden" name="stylist" value={mine.who} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="via" value={viaLink ? "link" : ""} />
            <input type="hidden" name="start" value={mine.start} />
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Label label="Full name"><input name="name" className="field" defaultValue={me.name} autoComplete="name" required minLength={2} maxLength={80} /></Label>
              <Label label="Mobile number" hint="Only so the salon can reach you"><input name="phone" type="tel" className="field" defaultValue={me.phone} autoComplete="tel" maxLength={30} /></Label>
            </div>
            <Label label={`Anything ${who.name.split(" ")[0]} should know?`} hint="Allergies, past colour, or how chatty you feel"><textarea name="note" rows={3} maxLength={500} className="field h-auto py-3" /></Label>
          </div>
          <aside className="card flex flex-col gap-4 p-6">
            <div>
              <h2 className="text-2xl">{longDay(date)}</h2>
              <p className="mt-1 text-lg">{clock(mine.start)} to {clock(mine.start + minutes)} with {who.name}</p>
              <p className="text-muted">{salon.name}, {salon.address}</p>
            </div>
            {lines}
            {choice && (
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">How much to pay now</legend>
                {([[false, `Pay a ${money(deposit)} deposit now`, `${money(total - deposit)} at the salon`], [true, `Pay ${money(total)} now`, "Nothing to do on the day"]] as const).map(([v, t, s]) => (
                  <label key={t} className="flex min-h-[60px] items-center gap-3.5 rounded-xl border border-line px-4 py-2.5 has-[:checked]:border-open has-[:checked]:bg-pale">
                    <input type="radio" name="pay" value={v ? "all" : "deposit"} checked={all === v} onChange={() => setAll(v)} />
                    <span><strong className="block font-semibold">{t}</strong><span className="text-sm text-muted">{s}</span></span>
                  </label>
                ))}
              </fieldset>
            )}
            <p className="rounded-lg bg-pale px-4 py-3 text-[15px] text-deep">{deposit && all && choice ? <><strong>Everything paid now.</strong> You get it back if you cancel at least {salon.cancelHours} hours before. After that the salon keeps {money(deposit)} and the rest comes back.</> : deposit ? <><strong>{money(deposit)} deposit now,</strong> then {money(total - deposit)} at the salon. You get it back if you cancel at least {salon.cancelHours} hours before.</> : <><strong>Pay at the salon.</strong> Nothing is taken now.</>}</p>
            <Submit className="min-h-[50px] w-full" busy="Booking…">{deposit ? `Pay ${money(all ? total : deposit)} and book` : "Book it"}</Submit>
            <p className="text-sm text-muted">By booking you agree to our <a href="/terms" target="_blank" className="underline underline-offset-2">terms</a> and <a href="/privacy" target="_blank" className="underline underline-offset-2">privacy policy</a>.</p>
            <p className="text-[15px] text-muted">Free to move or cancel until {salon.cancelHours} hours before.{salon.autoConfirm ? "" : " The salon confirms each booking, usually the same day."}</p>
          </aside>
        </ActionForm>
      </div>
    );

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_380px] lg:gap-10">
      <div className="flex min-w-0 flex-col gap-9">
        <h1 className="text-[clamp(30px,4vw,44px)]">Fit it into your day</h1>
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl">What are you having?</h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {menu.map((s) => {
              const on = picked.includes(s.id);
              return (
                <label key={s.id} className={`flex min-h-[60px] items-center gap-3 rounded-[10px] border px-4 py-2 ${on ? "border-open bg-pale" : "border-line bg-white hover:border-edge"}`}>
                  <input type="checkbox" checked={on} disabled={!on && picked.length >= 6} onChange={() => setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id])} />
                  <span className="flex-1"><strong className="block font-semibold">{s.name}</strong><span className="text-sm text-muted">{length(s.applyMin + s.developMin + s.finishMin)}</span></span>
                  <strong className="font-semibold">{money(s.priceCents)}</strong>
                </label>
              );
            })}
          </div>
        </section>
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl">Pick a chair and a start time</h2>
            <label className="flex items-center gap-2 text-[15px] font-semibold">Go to
              <input type="date" aria-label="Go to a day" className="field h-11 w-auto" value={date} min={days[0]?.date} max={last} onChange={(e) => { const v = e.target.value; if (!v || v > last) return; if (days.some((d) => d.date === v)) setDate(v); else router.replace(`/salons/${salon.slug}/book?services=${picked.join(",")}&date=${v}${viaLink ? "&via=link" : ""}`, { scroll: false }); }} />
            </label>
          </div>
          <div className="noscroll -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:px-0">
            {days.map((d) => <Button key={d.date} kind={d.date === date ? "solid" : "line"} aria-pressed={d.date === date} className="flex-none px-4" onClick={() => setDate(d.date)}>{shortDay(d.date)}</Button>)}
          </div>
          {!picked.length && <p className="border-t border-line py-6 text-muted">Add a service above and the times that fit appear here.</p>}
          {picked.length > 0 && !rows.length && <p className="border-t border-line py-6 text-muted">Nobody here does all of those in one visit. Take one off, or book them as two visits.</p>}
          {rows.map((r) => (
            <div key={r.id} className="grid gap-3 border-t border-line pt-5 sm:grid-cols-[200px_1fr] sm:gap-6">
              <div className="flex items-center gap-3">
                <Avatar name={r.name} photo={r.photo} size={52} />
                <div><strong className="text-[17px] font-semibold">{r.name}</strong><div className="text-sm text-muted">{r.title}</div></div>
              </div>
              <StartTimes key={date + picked.join()} who={r.name} starts={r.starts} parts={parts} range={range} chosen={mine?.who === r.id ? mine.start : null} onPick={(start) => setAt({ who: r.id, start })} />
            </div>
          ))}
          {rows.length > 0 && chosen[0] && (
            <details key={String(none)} open={none} className="border-t border-line py-2">
              <summary className="py-3 font-semibold">{none ? "Nothing fits this day. Join the waitlist" : "None of these work? Join the waitlist"}</summary>
              <Waitlist slug={salon.slug} service={chosen[0]} date={date} />
            </details>
          )}
        </section>
      </div>
      <aside className="card hidden flex-col gap-4 p-6 lg:sticky lg:top-6 lg:flex" aria-live="polite">
        {mine && who ? (
          <>
            <div><span className="font-semibold text-deep">{longDay(date)}</span><h2 className="mt-1 text-[34px] tabular-nums">{clock(mine.start)} to {clock(mine.start + minutes)}</h2><p className="text-muted">With {who.name} at {salon.name}</p></div>
            <Timeline parts={parts} start={mine.start} />
          </>
        ) : (
          <div><h2 className="text-[26px]">Pick a start time</h2><p className="mt-1.5 text-muted">{picked.length ? "Choose a time that fits." : "Add a service, then choose a time that fits."}</p></div>
        )}
        {lines}
        <Button className="min-h-[50px] w-full" disabled={!mine} onClick={next}>Continue</Button>
      </aside>
      <div className="sticky bottom-0 z-20 -mx-5 flex flex-col gap-3 border-t border-line bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3.5 shadow-bar lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div><strong className="text-xl font-semibold tabular-nums">{mine ? `${clock(mine.start)} to ${clock(mine.start + minutes)}` : "Pick a start time"}</strong><div className="text-sm text-muted">{longDay(date)}{minutes ? `, ${length(minutes)}` : ""}</div></div>
          <strong className="text-xl font-semibold">{money(total)}</strong>
        </div>
        <Button className="min-h-[50px] w-full" disabled={!mine} onClick={next}>Continue</Button>
      </div>
    </div>
  );
}

function Waitlist({ slug, service, date }: { slug: string; service: Service; date: string }) {
  const [win, setWin] = useState({ from: 720, to: 1020 });
  return (
    <ActionForm action={joinWaitlist} label="Join the waitlist" className="flex flex-col items-start gap-4 pb-4">
      <p className="text-muted">Tell us when you could come for {service.name.toLowerCase()} on {longDay(date)}. If a piece opens up, we email you and hold it for a few minutes. It shows in My bookings too.</p>
      <input type="hidden" name="salon" value={slug} />
      <input type="hidden" name="service" value={service.id} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="from" value={win.from} />
      <input type="hidden" name="to" value={win.to} />
      <div className="w-full"><WindowSlider from={win.from} to={win.to} min={Math.max(30, service.applyMin + service.developMin + service.finishMin)} onChange={(from, to) => setWin({ from, to })} /></div>
      <Submit kind="line">Join the waitlist</Submit>
    </ActionForm>
  );
}
