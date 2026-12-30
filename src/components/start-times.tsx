"use client";

import { useState } from "react";
import { openPieces, startTimes, totalMin, type Part } from "@/lib/availability";
import type { OpenDay } from "@/lib/market";
import { clock } from "@/lib/time";
import { Ribbon, type Range } from "./ribbon";

export const startsOn = (day: OpenDay | undefined, chairId: string, parts: Part[], openDeveloping: boolean) => {
  const c = day?.chairs.find((x) => x.id === chairId);
  return c && day!.notBefore !== null ? startTimes(c.hours, c.busy, parts, openDeveloping, day!.notBefore) : [];
};

/** One chair's day: the line, and the start times that fit on it. */
export function StartTimes({ starts, parts, range, chosen, onPick, who }: { starts: number[]; parts: Part[]; range: Range; chosen: number | null; onPick: (start: number) => void; who: string }) {
  const [all, setAll] = useState(false);
  const min = totalMin(parts);
  const neat = starts.filter((t, i) => t % 30 === 0 || i === 0 || t === chosen);
  const shown = all ? starts : neat.slice(0, 12);
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <Ribbon hours range={range} label={starts.length ? undefined : `${who} has nothing open`} pieces={[...openPieces(starts, min).map((p) => ({ ...p, kind: "open" as const })), ...(chosen === null ? [] : [{ start: chosen, end: chosen + min, kind: "mine" as const, label: "You" }])]} />
      {starts.length ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label={`Start times with ${who}`}>
          {shown.map((t) => (
            <button key={t} type="button" aria-pressed={t === chosen} onClick={() => onPick(t)} className="min-h-11 min-w-[72px] rounded-lg border border-[#8fbfa9] bg-white px-3 text-[15px] font-semibold tabular-nums text-deep hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">
              {clock(t)}
            </button>
          ))}
          {starts.length > shown.length && <button type="button" onClick={() => setAll(true)} className="min-h-11 px-2 text-[15px] font-semibold underline underline-offset-4">More times</button>}
        </div>
      ) : (
        <p className="flex min-h-11 items-center text-[15px] text-muted">No piece long enough on this day</p>
      )}
    </div>
  );
}

export const Timeline = ({ parts, start }: { parts: Part[]; start: number }) => {
  const rows = parts.map((p, i) => ({ ...p, at: start + parts.slice(0, i).reduce((n, x) => n + x.min, 0) }));
  return (
    <ol className="flex flex-col gap-[3px] text-[15px]">
      {rows.map((p) => (
        <li key={p.at} className="flex gap-3">
          <span className="w-10 flex-none tabular-nums text-muted">{clock(p.at)}</span>
          <span className={`w-3.5 flex-none rounded ${p.kind === "dev" ? "border border-dashed border-dash bg-sand" : "bg-ink"}`} style={{ minHeight: Math.max(26, p.min * 0.6) }} />
          <span className="flex-1 font-medium">{p.label}</span>
          <span className="text-muted">{p.min} min</span>
        </li>
      ))}
    </ol>
  );
};
