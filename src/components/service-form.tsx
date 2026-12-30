"use client";

import { useState } from "react";
import { saveService } from "@/actions/panel";
import type { Service } from "@/db/schema";
import { length } from "@/lib/time";
import { ActionForm, Submit } from "./submit";
import { Avatar, Label } from "./ui";

export function ServiceForm({ service: s, names, team }: { service?: Service; names: { name: string; services: string[] }[]; team: { id: string; name: string; photo: string | null; does: boolean }[] }) {
  const [group, setGroup] = useState(s?.category ?? names[0].name);
  const [mins, setMins] = useState({ apply: s?.applyMin ?? 45, develop: s?.developMin ?? 0, finish: s?.finishMin ?? 0 });
  const num = (k: keyof typeof mins, label: string) => (
    <Label label={label}><input name={k} type="number" inputMode="numeric" min={k === "apply" ? 5 : 0} max={480} step={5} required className="field" value={mins[k]} onChange={(e) => setMins({ ...mins, [k]: Number(e.target.value) })} /></Label>
  );
  return (
    <ActionForm action={saveService} label={s ? `Edit ${s.name}` : "Add a service"}>
      <input type="hidden" name="id" value={s?.id ?? ""} />
      <Label label="Group"><select name="category" className="field" value={group} onChange={(e) => setGroup(e.target.value)}>{names.map((c) => <option key={c.name}>{c.name}</option>)}</select></Label>
      <Label label="Name" hint="Use a suggested name so customers find it in search"><input name="name" className="field" list="names" defaultValue={s?.name} required minLength={2} maxLength={60} autoComplete="off" /></Label>
      <datalist id="names">{names.find((c) => c.name === group)?.services.map((n) => <option key={n} value={n} />)}</datalist>
      <fieldset>
        <legend className="mb-1.5 text-[15px] font-semibold">Minutes, {length(mins.apply + mins.develop + mins.finish) || "none yet"} in all</legend>
        <div className="grid grid-cols-3 gap-2.5">{num("apply", "Hands-on")}{num("develop", "Developing")}{num("finish", "Finish")}</div>
        <div aria-hidden="true" className="mt-3 flex h-6 gap-[3px]">{(["apply", "develop", "finish"] as const).map((k) => mins[k] > 0 && <span key={k} style={{ flexGrow: mins[k] }} className={`basis-0 rounded ${k === "develop" ? "border border-dashed border-dash bg-sand" : "bg-[#9db3a8]"}`} />)}</div>
        <p className="mt-2 text-sm text-muted">Leave developing at 0 unless the client waits while something sets.</p>
      </fieldset>
      <Label label="Price, in dollars"><input name="price" type="number" inputMode="decimal" min={0} step="0.01" required className="field" defaultValue={s ? s.priceCents / 100 : undefined} /></Label>
      {team.length > 0 && <fieldset><legend className="mb-1 text-[15px] font-semibold">Who does it</legend>{team.map((t) => <label key={t.id} className="flex min-h-12 items-center gap-3 border-t border-line"><input type="checkbox" name="does" value={t.id} defaultChecked={t.does} /><Avatar name={t.name} photo={t.photo} size={32} />{t.name}</label>)}</fieldset>}
      <Submit>{s ? "Save service" : "Add service"}</Submit>
    </ActionForm>
  );
}
