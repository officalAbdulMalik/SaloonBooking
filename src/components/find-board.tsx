"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { openPieces } from "@/lib/availability";
import type { Found } from "@/lib/market";
import { clock, longDay, money } from "@/lib/time";
import { Icon } from "./icon";
import { DAY, Key, PieceText, place } from "./ribbon";
import { Button, Label, LinkButton, Photo } from "./ui";
import { WindowSlider } from "./window-slider";

type Props = { found: Found[]; services: string[]; areas: string[]; service: string; area: string; date: string; first: string; last: string; initial: { from: number; to: number } };
const POPULAR = ["Cut and finish", "Root colour", "Skin fade", "Balayage", "Gel manicure", "Blow dry"];

export function FindBoard({ found, services, areas, service, area, date, first, last, initial }: Props) {
  const router = useRouter();
  const [win, setWin] = useState(initial);
  const [pending, start] = useTransition();

  const url = (change: Record<string, string>) => {
    const q = new URLSearchParams({ service, area, date, from: String(win.from), to: String(win.to), ...change });
    if (!q.get("area")) q.delete("area");
    return `/find?${q}`;
  };
  const go = (change: Record<string, string>) => start(() => router.push(url(change), { scroll: false }));

  const rows = found
    .map((s) => ({ ...s, fits: s.starts.filter((t) => t >= win.from && t + s.minutes <= win.to) }))
    .sort((a, b) => Number(!a.fits.length) - Number(!b.fits.length));
  const n = rows.filter((r) => r.fits.length).length;
  const shown = rows.filter((r) => r.fits.length);
  const popular = [...new Set([service, ...POPULAR.filter((p) => services.includes(p))])].slice(0, 6);

  return (
    <div className={`flex flex-col gap-5 transition-opacity ${pending ? "opacity-60" : ""}`} aria-busy={pending}>
      <div className="flex flex-wrap items-end gap-3.5">
        <div className="flex-[2_1_360px]">
          <h1 className="text-[clamp(28px,3.4vw,40px)]" aria-live="polite">{n} {n === 1 ? "salon has" : "salons have"} room for you</h1>
          <p className="mt-1 text-muted">{longDay(date)}</p>
        </div>
        <Label label="Service" className="flex-[1_1_180px]"><select className="field" value={service} onChange={(e) => go({ service: e.target.value })}>{services.map((s) => <option key={s}>{s}</option>)}</select></Label>
        <Label label="Where" className="flex-[1_1_140px]"><select className="field" value={area} onChange={(e) => go({ area: e.target.value })}><option value="">Anywhere</option>{areas.map((a) => <option key={a}>{a}</option>)}</select></Label>
        <Label label="Day" className="flex-[1_1_150px]"><input type="date" className="field" defaultValue={date} min={first} max={last} onChange={(e) => { const v = e.target.value; if (v >= first && v <= last) go({ date: v }); }} /></Label>
      </div>
      <div className="noscroll -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:px-0">
        {popular.map((s) => (
          <Button key={s} kind={s === service ? "solid" : "line"} aria-pressed={s === service} className="flex-none px-4" onClick={() => s !== service && go({ service: s })}>{s}</Button>
        ))}
      </div>

      <section aria-label="Salons" className="md:card md:px-6 md:pb-2">
        <div className="flex flex-wrap items-end gap-x-7 gap-y-2 pb-4 md:py-5">
          <div className="flex w-full justify-between md:block md:w-[300px]">
            <strong className="text-[17px] font-semibold">When can you go?</strong>
            <p className="text-[15px] text-muted">Drag either end</p>
          </div>
          <div className="min-w-0 flex-1">
            <WindowSlider from={win.from} to={win.to} onChange={(from, to, done) => { setWin({ from, to }); if (done) window.history.replaceState(null, "", url({ from: String(from), to: String(to) })); }} />
          </div>
          <div className="hidden w-[120px] md:block" />
        </div>
        <ul className="flex flex-col gap-3 md:gap-0">
          {shown.map((s) => (
            <li key={s.id} className="card flex flex-col gap-3.5 p-3.5 md:flex-row md:items-stretch md:gap-7 md:rounded-none md:border-0 md:border-t md:p-0">
              <div className="flex items-center gap-3.5 md:w-[300px] md:py-2.5">
                <span className="relative size-[52px] flex-none overflow-hidden rounded-[10px] md:size-[76px]"><Photo src={s.photo} sizes="76px" /></span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg md:text-xl"><Link href={`/salons/${s.slug}`} className="underline-offset-4 hover:underline">{s.name}</Link></h2>
                  <p className="text-[15px] text-muted">{s.area}</p>
                  {s.rating && <p className="flex items-center gap-1 text-sm font-semibold"><Icon name="star" size={15} /><span className="sr-only">Rated</span>{s.rating.toFixed(1)}</p>}
                </div>
                <strong className="font-semibold md:hidden">{money(s.fromCents)}</strong>
              </div>
              <div className="relative min-w-0 flex-1 md:py-[26px]">
                <div aria-hidden="true" className="absolute inset-y-[-5px] rounded-lg border-2 border-ink bg-sand md:inset-y-0 md:rounded-none md:border-y-0" style={{ left: place({ start: win.from, end: win.to }, DAY).left, width: `${((win.to - win.from) / (DAY.to - DAY.from)) * 100}%` }} />
                <div className="relative h-11">
                  <div className="hatch absolute inset-0 rounded-md opacity-75" />
                  {openPieces(s.starts, s.minutes).map((p) => {
                    const at = s.fits.find((t) => t >= p.start && t < p.end);
                    const cls = "@container slide absolute inset-y-0 flex items-center justify-center overflow-hidden whitespace-nowrap rounded-md text-sm font-semibold tabular-nums";
                    return at === undefined ? (
                      <span key={p.start} title={`Open ${clock(p.start)} to ${clock(p.end)}`} className={`${cls} bg-soft`} style={place(p, DAY)} />
                    ) : (
                      <Link key={p.start} href={`/salons/${s.slug}/book?services=${s.serviceId}&date=${date}&start=${at}`} aria-label={`Book ${s.name} at ${clock(at)}`} className={`${cls} bg-open text-white hover:bg-deep`} style={place(p, DAY)}>
                        <PieceText>{clock(at)}</PieceText>
                      </Link>
                    );
                  })}
                </div>
              </div>
              <div className="hidden w-[120px] flex-col justify-center md:flex">
                <strong className="text-lg font-semibold">{money(s.fromCents)}</strong>
                <span className="text-sm text-muted">First fit {clock(s.fits[0])}</span>
              </div>
            </li>
          ))}
        </ul>
        {n === 0 && (
          <div className="flex flex-col items-start gap-3.5 border-t border-line py-10">
            <h2 className="text-2xl">Nothing fits that window yet</h2>
            <p className="text-muted">{found.length ? "Widen the hours above, try another day, or open a salon to join its waitlist." : `No salon ${area ? `in ${area} ` : ""}offers ${service.toLowerCase()} yet.`}</p>
            <div className="flex flex-wrap gap-2">
              {found.length > 0 && <Button kind="line" onClick={() => setWin({ from: DAY.from, to: DAY.to })}>Show the whole day</Button>}
              {found.slice(0, 3).map((s) => <LinkButton key={s.id} kind="line" href={`/salons/${s.slug}/book?services=${s.serviceId}&date=${date}`}>{s.name}</LinkButton>)}
            </div>
          </div>
        )}
      </section>
      <Key items={[["open", "Fits your window"], ["soft", "Open, outside your window"], ["taken", "Taken"]]} />
    </div>
  );
}
