"use client";

import { useState } from "react";
import type { Part } from "@/lib/availability";
import type { OpenDay } from "@/lib/market";
import { clock, longDay, shortDay } from "@/lib/time";
import { rangeFor } from "./ribbon";
import { StartTimes, startsOn } from "./start-times";
import { ActionForm, Submit } from "./submit";
import { Avatar, Button } from "./ui";

type State = { error?: string; ok?: string };
type Props = { action: (s: State, f: FormData) => Promise<State>; refCode: string; parts: Part[]; days: OpenDay[]; chairs: { id: string; name: string; photo: string | null }[]; openDeveloping: boolean };

/** Slides a visit to another open piece. The salon can also hand it to someone else. */
export function MoveBoard({ action, refCode, parts, days, chairs, openDeveloping }: Props) {
  const free = days.map((d) => chairs.some((c) => startsOn(d, c.id, parts, openDeveloping).length));
  const [date, setDate] = useState(days[Math.max(0, free.indexOf(true))]?.date);
  const [at, setAt] = useState<{ who: string; start: number } | null>(null);
  const day = days.find((d) => d.date === date);
  const range = rangeFor(day?.chairs.map((c) => c.hours) ?? []);
  return (
    <ActionForm action={action} label="Move this booking" className="flex flex-col gap-4">
      <input type="hidden" name="ref" value={refCode} />
      <input type="hidden" name="date" value={date ?? ""} />
      <input type="hidden" name="start" value={at?.start ?? ""} />
      <input type="hidden" name="stylist" value={at?.who ?? ""} />
      <div className="noscroll flex gap-2 overflow-x-auto p-1">
        {days.map((d) => <Button key={d.date} kind={d.date === date ? "solid" : "line"} aria-pressed={d.date === date} className="flex-none px-4" onClick={() => { setDate(d.date); setAt(null); }}>{shortDay(d.date)}</Button>)}
      </div>
      {chairs.map((c) => (
        <div key={c.id} className="flex flex-col gap-2">
          {chairs.length > 1 && <span className="flex items-center gap-2 font-semibold"><Avatar name={c.name} photo={c.photo} size={30} />{c.name}</span>}
          <StartTimes key={date} who={c.name} starts={startsOn(day, c.id, parts, openDeveloping)} parts={parts} range={range} chosen={at?.who === c.id ? at.start : null} onPick={(start) => setAt({ who: c.id, start })} />
        </div>
      ))}
      <Submit disabled={!at} busy="Moving…" className="self-start">{at && date ? `Move to ${longDay(date)}, ${clock(at.start)}` : "Pick a new time"}</Submit>
    </ActionForm>
  );
}
