"use client";

import { DAY, Hours, type Range } from "./ribbon";
import { clock } from "@/lib/time";

/** "When can you go?" Two handles on one line. Works by drag, tap and arrow keys. */
export function WindowSlider({ from, to, onChange, range = DAY, min = 30, hours = true }: { from: number; to: number; onChange: (from: number, to: number, done: boolean) => void; range?: Range; min?: number; hours?: boolean }) {
  const pc = (m: number) => ((m - range.from) / (range.to - range.from)) * 100;
  const common = { type: "range", min: range.from, max: range.to, step: 15, className: "window-end" } as const;
  return (
    <div className="flex flex-col gap-1.5">
      {hours && <Hours range={range} />}
      <div className="relative h-[52px] rounded-lg border border-line bg-ground">
        <div className="absolute -inset-y-px flex items-center justify-center overflow-hidden whitespace-nowrap bg-sand text-[15px] font-bold tabular-nums" style={{ left: `${pc(from)}%`, width: `${pc(to) - pc(from)}%` }}>
          {clock(from)} to {clock(to)}
        </div>
        <input {...common} aria-label="Earliest you can start" aria-valuetext={clock(from)} value={from} onChange={(e) => onChange(Math.min(+e.target.value, to - min), to, false)} onPointerUp={() => onChange(from, to, true)} onKeyUp={() => onChange(from, to, true)} />
        <input {...common} aria-label="Latest you can finish" aria-valuetext={clock(to)} value={to} onChange={(e) => onChange(from, Math.max(+e.target.value, from + min), false)} onPointerUp={() => onChange(from, to, true)} onKeyUp={() => onChange(from, to, true)} />
      </div>
    </div>
  );
}
