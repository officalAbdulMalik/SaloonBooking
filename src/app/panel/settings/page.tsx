import type { Metadata } from "next";
import { checkStripe, connectStripe, saveDeposit, salonPhoto, savePage, saveRules } from "@/actions/panel";
import { CopyLink } from "@/components/copy-link";
import { PhotoForm } from "@/components/photo-form";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Label, LinkButton, Photo, Section, Tag, Toggle } from "@/components/ui";
import { requireSalon } from "@/lib/auth";
import { paymentsOn } from "@/lib/env";
import { COUNTRIES } from "@/lib/countries";

export const metadata: Metadata = { title: "Online booking" };
const pick = (list: [number, string][], now: number) => (list.some(([v]) => v === now) ? list : [...list, [now, String(now)] as [number, string]]).map(([v, t]) => <option key={v} value={v}>{t}</option>);

export default async function Settings() {
  const { salon: s } = await requireSalon();
  const online = paymentsOn();
  const ready = online && (await checkStripe());
  return (
    <>
      <Head title="Online booking">{s.status === "live" && <LinkButton kind="line" href={`/salons/${s.slug}`}>See your page</LinkButton>}</Head>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="flex flex-col gap-5">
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
        </Section>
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
        <div className="flex flex-col gap-5">
          <div id="deposits"><Section title="Deposits" right={ready ? <Tag tone="ok">On</Tag> : undefined}>
            {!online ? <p className="text-muted">Customers pay you at the salon. Deposits appear here once online payments are switched on.</p> : ready ? (
              <ActionForm action={saveDeposit} label="Deposits">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Label label="Ask for a deposit on"><select name="depositRule" className="field" defaultValue={s.depositRule}><option value="none">Nothing</option><option value="long">Visits over 90 minutes</option><option value="all">Every visit</option></select></Label>
                  <Label label="Amount, $"><input name="amount" type="number" inputMode="decimal" min={1} max={500} step="0.01" className="field" defaultValue={s.depositCents / 100} required /></Label>
                </div>
                <p className="text-[15px] text-muted">It comes off their total on the day. If they cancel inside your free window, or you cancel, it goes back to them. If they cancel late or don’t come, you keep it.</p>
                <Submit className="self-start">Save deposits</Submit>
              </ActionForm>
            ) : (
              <ActionForm action={connectStripe} label="Get paid online">
                <p className="text-muted">{s.stripeAccount ? "Stripe still needs a few details before it can pay you." : "Take deposits by card and have them paid to your bank. Stripe handles the money and asks who you are and where to pay you."}</p>
                {!s.stripeAccount && <Label label="Your bank account is in"><select name="country" className="field" defaultValue="us">{COUNTRIES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Label>}
                <Submit kind="line" className="self-start" busy="Opening Stripe…">{s.stripeAccount ? "Carry on with Stripe" : "Connect with Stripe"}</Submit>
              </ActionForm>
            )}
          </Section></div>
          <Section title="Your booking link"><CopyLink label="Your booking link" path={`/salons/${s.slug}/book?via=link`} /><p className="text-[15px] text-muted">Put it in your bio or on your website. Reports show how many people used it.</p></Section>
          <Section title="Photos">
            <div className="flex flex-col gap-3"><div className="relative h-[200px] overflow-hidden rounded-[10px]"><Photo src={s.photo} alt="Your cover photo" sizes="600px" /></div><PhotoForm action={salonPhoto} spot="cover" label={s.photo ? "Change cover photo" : "Add a cover photo"} remove={s.photo ?? undefined} removeLabel="Remove cover photo" /></div>
            <div className="flex flex-col gap-3 border-t border-line pt-4">
              <p className="text-[15px] text-muted">Show your work. The first two sit beside your cover on a computer, and people can look through all of them on your page.</p>
              {s.gallery.length > 0 && <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{s.gallery.map((g, i) => <li key={g} className="flex flex-col gap-1"><span className="relative block h-[130px] overflow-hidden rounded-lg"><Photo src={g} alt={`Gallery photo ${i + 1}`} sizes="220px" /></span><PhotoForm action={salonPhoto} spot="gallery" remove={g} removeLabel={`Remove gallery photo ${i + 1}`} /></li>)}</ul>}
              {s.gallery.length < 6 && <PhotoForm action={salonPhoto} spot="gallery" label="Add to gallery" />}
            </div>
          </Section>
        </div>
      </div>
    </>
  );
}
