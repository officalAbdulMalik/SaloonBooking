"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { clock } from "@/lib/time";
import { Button, Label } from "./ui";
import { WindowSlider } from "./window-slider";

export function HomeSearch({ services, areas, date, first, last }: { services: string[]; areas: string[]; date: string; first: string; last: string }) {
  const router = useRouter();
  const [win, setWin] = useState({ from: 780, to: 1050 });
  return (
    <form
      className="mx-auto flex max-w-[1096px] flex-col gap-5 rounded-[14px] border border-line bg-white p-5 shadow-lift sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const q = new URLSearchParams({ service: String(f.get("service")), date: String(f.get("date")), from: String(win.from), to: String(win.to) });
        if (f.get("area")) q.set("area", String(f.get("area")));
        router.push(`/find?${q}`);
      }}
    >
      <div className="grid items-end gap-3.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <Label label="Service"><select name="service" className="field" defaultValue="Cut and finish">{services.map((s) => <option key={s}>{s}</option>)}</select></Label>
        <Label label="Where"><select name="area" className="field"><option value="">Anywhere</option>{areas.map((a) => <option key={a}>{a}</option>)}</select></Label>
        <Label label="Day"><input type="date" name="date" className="field" defaultValue={date} min={first} max={last} required /></Label>
        <Button type="submit" className="min-h-12 px-6 max-lg:!hidden">Show open chairs</Button>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap justify-between gap-1.5 text-sm">
          <span className="font-semibold">When can you go?</span>
          <span className="text-muted">Between {clock(win.from)} and {clock(win.to)}</span>
        </div>
        <WindowSlider from={win.from} to={win.to} onChange={(from, to) => setWin({ from, to })} />
      </div>
      <Button type="submit" className="min-h-[50px] lg:!hidden">Show open chairs</Button>
    </form>
  );
}
