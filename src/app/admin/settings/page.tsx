import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { saveSettings } from "@/actions/admin";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Avatar, Label, Section, Tag } from "@/components/ui";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { emailOn, firebaseConfig, paymentsOn } from "@/lib/env";
import { settings } from "@/lib/admin";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  await requireAdmin();
  const [s, admins] = await Promise.all([settings(), (await getDb()).select().from(users).where(eq(users.role, "admin"))]);
  const services: [string, string, boolean][] = [["Email", "Bookings, reminders and waitlist offers", emailOn()], ["Online payments", "Deposits and refunds through Stripe", paymentsOn()], ["Sign-in", "Passwords and Google, through Firebase", Boolean(firebaseConfig())]];
  return (
    <>
      <Head title="Settings" />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Section title="Rules for every salon">
          <ActionForm action={saveSettings} label="Platform settings">
            <Label label="Your fee on finished visits, %"><input name="feePct" type="number" inputMode="decimal" step="0.01" min={0} max={50} className="field" defaultValue={Number(s.feePct)} required /></Label>
            <Label label="Hold a waitlist offer for, minutes"><input name="offerHoldMin" type="number" inputMode="numeric" min={5} max={120} className="field" defaultValue={s.offerHoldMin} required /></Label>
            <Label label="Support email" hint="Shown on the help page"><input name="supportEmail" type="email" className="field" defaultValue={s.supportEmail} maxLength={200} /></Label>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Label label="Solo plan, $ a month"><input name="soloPriceCents" type="number" inputMode="decimal" step="0.01" min={0} className="field" defaultValue={s.soloPriceCents === null ? "" : s.soloPriceCents / 100} /></Label>
              <Label label="Salon plan, $ a month"><input name="salonPriceCents" type="number" inputMode="decimal" step="0.01" min={0} className="field" defaultValue={s.salonPriceCents === null ? "" : s.salonPriceCents / 100} /></Label>
            </div>
            <p className="-mt-2 text-sm text-muted">Shown on the For salons page. Leave empty and it asks people to get in touch instead.</p>
            <Label label="Company name"><input name="companyName" className="field" defaultValue={s.companyName} maxLength={120} /></Label>
            <Label label="Company address" hint="Both appear in your terms and privacy policy"><input name="companyAddress" className="field" defaultValue={s.companyAddress} maxLength={300} /></Label>
            <Submit className="self-start">Save changes</Submit>
          </ActionForm>
        </Section>
        <div className="flex flex-col gap-5">
          <Section title="Connected services"><ul>{services.map(([t, d, on]) => <li key={t} className="flex items-center gap-3 border-t border-line py-3"><div className="flex-1"><strong className="font-semibold">{t}</strong><p className="text-[15px] text-muted">{d}</p></div><Tag tone={on ? "ok" : "warn"}>{on ? "On" : "Not connected"}</Tag></li>)}</ul><p className="text-sm text-muted">Each one is switched on by adding its keys on your server. The README lists them.</p></Section>
          <Section title="People with access"><ul>{admins.map((a) => <li key={a.id} className="flex items-center gap-3 border-t border-line py-3"><Avatar name={a.name || a.email} photo={a.photo} size={40} /><div className="min-w-0 flex-1"><strong className="block truncate font-semibold">{a.name || a.email}</strong><span className="block truncate text-[15px] text-muted">{a.email}</span></div><Tag>Admin</Tag></li>)}</ul><p className="text-sm text-muted">Add someone by putting their email in ADMIN_EMAILS on your server. They become an admin the next time they sign in.</p></Section>
        </div>
      </div>
    </>
  );
}
