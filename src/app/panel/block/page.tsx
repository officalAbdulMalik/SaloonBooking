import type { Metadata } from "next";
import { blockTime } from "@/actions/panel";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Label, LinkButton } from "@/components/ui";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { nowIn } from "@/lib/panel";
import { loadChairs } from "@/lib/schedule";
import { isDate } from "@/lib/time";

export const metadata: Metadata = { title: "Block time" };

export default async function Block({ searchParams }: PageProps<"/panel/block">) {
  const { salon, stylistId } = await requireStaff();
  const q = await searchParams;
  const chairs = (await loadChairs(await getDb(), [salon.id])).filter((c) => !stylistId || c.id === stylistId);
  const off = q.back === "team" && !stylistId;
  const date = isDate(q.date) ? q.date : nowIn(salon).date;
  return (
    <>
      <Head title={off ? "Add time off" : "Block time"} sub="Customers can’t book these hours."><LinkButton kind="ghost" href={off ? "/panel/team" : `/panel/calendar?date=${date}`}>Back</LinkButton></Head>
      <ActionForm action={blockTime} label="Block time" className="card grid max-w-[640px] gap-4 p-6 sm:grid-cols-2">
        <input type="hidden" name="back" value={off ? "team" : ""} />
        <Label label="Chair" className="sm:col-span-2"><select name="stylist" className="field" defaultValue={typeof q.stylist === "string" ? q.stylist : undefined}>{chairs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Label>
        <Label label="Day"><input type="date" name="date" className="field" defaultValue={date} required /></Label>
        <Label label="Last day" hint="Only for more than one day"><input type="date" name="until" className="field" min={date} /></Label>
        <label className="flex min-h-11 items-center gap-3 font-semibold sm:col-span-2"><input type="checkbox" name="whole" defaultChecked={off} />Whole days</label>
        <Label label="From" hint="Ignored for whole days"><input type="time" name="from" step={300} className="field" defaultValue="12:00" required /></Label>
        <Label label="To"><input type="time" name="to" step={300} className="field" defaultValue="13:00" required /></Label>
        <Label label="Reason" hint="Only your team sees this" className="sm:col-span-2"><input name="reason" className="field" placeholder={off ? "Holiday" : "Lunch"} maxLength={80} /></Label>
        <Submit className="justify-self-start">{off ? "Save time off" : "Block it"}</Submit>
      </ActionForm>
    </>
  );
}
