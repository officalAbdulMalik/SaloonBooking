import Link from "next/link";
import type { Lane } from "@/lib/panel";
import { clock } from "@/lib/time";
import { Hours, Key, PieceText, place, type Range } from "./ribbon";
import { Avatar } from "./ui";

/** The day board. Tap a visit to open it, or an open piece to book someone in. */
export function Lanes({ lanes, range, date, now, chosen, tall = false }: { lanes: Lane[]; range: Range; date: string; now?: number; chosen?: string; tall?: boolean }) {
  const h = tall ? 72 : 52;
  const cell = "@container absolute inset-y-0 flex flex-col justify-center overflow-hidden whitespace-nowrap rounded-md text-[13px] leading-tight";
  const left = now === undefined ? null : ((now - range.from) / (range.to - range.from)) * 100;
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto pb-1" tabIndex={0} role="region" aria-label="The day by chair">
        <div className="relative flex min-w-[860px] flex-col gap-2">
          <Hours range={range} className="pl-[168px]" />
          {lanes.map((l) => (
            <div key={l.chair.id} className="flex items-center gap-3">
              <span className="flex w-[156px] flex-none items-center gap-2.5 text-[15px] font-semibold"><Avatar name={l.chair.name} photo={l.chair.photo} size={36} /><span className="truncate">{l.chair.name}</span></span>
              <div className="hatch relative flex-1 overflow-hidden rounded-md" style={{ height: h }}>
                {l.gaps.map((g) => (
                  <Link key={`g${g.start}`} href={`/panel/new?date=${date}&stylist=${l.chair.id}&start=${g.start}`} aria-label={`${l.chair.name} is open ${clock(g.start)} to ${clock(g.end)}. Book someone in`} style={place(g, range)} className={`${cell} border border-open bg-white font-semibold text-deep hover:bg-pale`}>
                    <PieceText>{clock(g.start)}</PieceText>
                  </Link>
                ))}
                {l.developing.map((d) => (
                  <Link key={`d${d.start}`} href={`/panel/new?date=${date}&stylist=${l.chair.id}&start=${d.start}`} title={`Colour developing, ${clock(d.start)} to ${clock(d.end)}. Free for a short service`} aria-label={`Developing time, ${clock(d.start)} to ${clock(d.end)}. Book a short service`} style={place(d, range)} className={`${cell} border border-dashed border-dash bg-sand font-semibold text-ink hover:bg-white`}><PieceText>Free</PieceText></Link>
                ))}
                {l.blocks.map((b) => <span key={b.id} title={`${b.reason}, ${clock(b.start)} to ${clock(b.end)}`} style={place(b, range)} className={`${cell} bg-edge font-semibold`}><PieceText>{b.reason}</PieceText></span>)}
                {l.visits.flatMap((v) => {
                  const parts = v.booking.parts;
                  const at = parts.map((_, i) => v.start + parts.slice(0, i).reduce((n, p) => n + p.min, 0));
                  return parts.map((p, i) => p.kind === "work" && (
                    <Link key={v.booking.id + i} href={`/panel/calendar?date=${date}&sel=${v.booking.ref}`} scroll={false} aria-label={`${v.client.name}, ${v.booking.title}, ${clock(at[i])} to ${clock(at[i] + p.min)}`} title={`${v.client.name}, ${p.label}, ${clock(at[i])} to ${clock(at[i] + p.min)}`} style={place({ start: at[i], end: at[i] + p.min }, range)} className={`${cell} px-1.5 text-ink hover:brightness-95 ${v.booking.status === "no_show" ? "bg-quiet line-through" : v.booking.status === "pending" ? "border border-dashed border-ink bg-booked" : "bg-booked"} ${chosen === v.booking.ref ? "z-10 ring-3 ring-inset ring-ink" : ""}`}>
                      <strong className="hidden font-semibold @min-[34px]:block">{v.client.name.split(" ")[0]}</strong>
                      {tall && <span className="hidden text-xs text-[#4e524e] @min-[80px]:block">{p.label}</span>}
                    </Link>
                  ));
                })}
              </div>
            </div>
          ))}
          {left !== null && left > 0 && left < 100 && <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-[168px] right-0 top-5"><div className="absolute inset-y-0 w-0.5 bg-alert" style={{ left: `${left}%` }} /></div>}
        </div>
      </div>
      <Key items={[["work", "With a client"], ["dev", "Colour developing"], ["outline", "Open to book"], ["taken", "Off"]]} />
    </div>
  );
}
