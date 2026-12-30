import type { Metadata } from "next";
import { savePage, saveRules } from "@/actions/panel";
import { CopyLink } from "@/components/copy-link";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Label, LinkButton, Section, Toggle } from "@/components/ui";
import { requireSalon } from "@/lib/auth";

export const metadata: Metadata = { title: "Online booking" };
const pick = (list: [number, string][], now: number) => (list.some(([v]) => v === now) ? list : [...list, [now, String(now)] as [number, string]]).map(([v, t]) => <option key={v} value={v}>{t}</option>);

export default async function Settings() {
  const { salon: s } = await requireSalon();
  return (
    <>
      <Head title="Online booking">{s.status === "live" && <LinkButton kind="line" href={`/salons/${s.slug}`}>See your page</LinkButton>}</Head>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Section title="Booking rules">
          <ActionForm action={saveRules} label="Booking rules">
            <div className="grid gap-3.5 sm:grid-cols-3">
              <Label label="Earliest notice"><select name="minNoticeMin" className="field" defaultValue={s.minNoticeMin}>{pick([[0, "None"], [30, "30 minutes"], [60, "1 hour"], [120, "2 hours"], [240, "4 hours"], [1440, "1 day"], [2880, "2 days"]], s.minNoticeMin)}</select></Label>
              <Label label="How far ahead"><select name="maxAheadDays" className="field" defaultValue={s.maxAheadDays}>{pick([[14, "2 weeks"], [28, "4 weeks"], [56, "8 weeks"], [84, "12 weeks"], [180, "6 months"]], s.maxAheadDays)}</select></Label>
              <Label label="Free to move until"><select name="cancelHours" className="field" defaultValue={s.cancelHours}>{pick([[0, "The start"], [4, "4 hours before"], [12, "12 hours before"], [24, "24 hours before"], [48, "48 hours before"]], s.cancelHours)}</select></Label>
            </div>
            <div>
              <Toggle name="autoConfirm" label="Confirm bookings automatically" hint="Turn off to approve each one yourself" defaultChecked={s.autoConfirm} />
              <Toggle name="offerWaitlist" label="Offer gaps to the waitlist" hint="First to accept gets the time" defaultChecked={s.offerWaitlist} />
              <Toggle name="openDeveloping" label="Open developing time" hint="Short services can fill the wait during colour" defaultChecked={s.openDeveloping} />
              <Toggle name="listed" label="Show us in SaloonBooking search" hint="Off, people can still book through your own link" defaultChecked={s.listed} />
            </div>
            <Submit className="self-start">Save rules</Submit>
          </ActionForm>
          <p className="rounded-lg bg-ground px-4 py-3 text-[15px] text-muted">Customers pay you at the salon. Deposits will appear here once online payments are switched on.</p>
        </Section>
        <div className="flex flex-col gap-5">
          <Section title="Your booking link"><CopyLink label="Your booking link" path={`/salons/${s.slug}/book?via=link`} /><p className="text-[15px] text-muted">Put it in your bio or on your website. Reports show how many people used it.</p></Section>
          <Section title="Your page">
            <ActionForm action={savePage} label="Your page">
              <Label label="Salon name"><input name="name" className="field" defaultValue={s.name} required minLength={2} maxLength={80} /></Label>
              <Label label="Address"><input name="address" className="field" defaultValue={s.address} required minLength={4} maxLength={200} /></Label>
              <div className="grid gap-3.5 sm:grid-cols-2"><Label label="Area"><input name="area" className="field" defaultValue={s.area} required minLength={2} maxLength={80} /></Label><Label label="Phone"><input name="phone" type="tel" className="field" defaultValue={s.phone} maxLength={30} /></Label></div>
              <Label label="Good to know" hint="Access, parking, patch tests"><textarea name="about" rows={3} maxLength={600} className="field h-auto py-3" defaultValue={s.about} /></Label>
              <Submit className="self-start">Save page</Submit>
            </ActionForm>
          </Section>
        </div>
      </div>
    </>
  );
}
