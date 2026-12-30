import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { saveSettings } from "@/actions/admin";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Avatar, Label, Section, Tag } from "@/components/ui";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { settings } from "@/lib/admin";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  await requireAdmin();
  const [s, admins] = await Promise.all([settings(), (await getDb()).select().from(users).where(eq(users.role, "admin"))]);
  const services: [string, string, boolean][] = [["Sign-in emails", "Sends 6 digit codes", Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)], ["Online payments", "Deposits, refunds and payouts", false], ["Text messages", "Reminders and waitlist alerts", false]];
  return (
    <>
      <Head title="Settings" />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Section title="Rules for every salon">
          <ActionForm action={saveSettings} label="Platform settings">
            <Label label="Your fee on finished visits, %"><input name="feePct" type="number" inputMode="decimal" step="0.01" min={0} max={50} className="field" defaultValue={Number(s.feePct)} required /></Label>
            <Label label="Hold a waitlist offer for, minutes"><input name="offerHoldMin" type="number" inputMode="numeric" min={5} max={120} className="field" defaultValue={s.offerHoldMin} required /></Label>
            <Label label="Support email" hint="Shown on the help page"><input name="supportEmail" type="email" className="field" defaultValue={s.supportEmail} maxLength={200} /></Label>
            <Submit className="self-start">Save changes</Submit>
          </ActionForm>
        </Section>
        <div className="flex flex-col gap-5">
          <Section title="Connected services"><ul>{services.map(([t, d, on]) => <li key={t} className="flex items-center gap-3 border-t border-line py-3"><div className="flex-1"><strong className="font-semibold">{t}</strong><p className="text-[15px] text-muted">{d}</p></div><Tag tone={on ? "ok" : "warn"}>{on ? "On" : "Not connected"}</Tag></li>)}</ul></Section>
          <Section title="People with access"><ul>{admins.map((a) => <li key={a.id} className="flex items-center gap-3 border-t border-line py-3"><Avatar name={a.name || a.email} photo={a.photo} size={40} /><div className="min-w-0 flex-1"><strong className="block truncate font-semibold">{a.name || a.email}</strong><span className="block truncate text-[15px] text-muted">{a.email}</span></div><Tag>Admin</Tag></li>)}</ul><p className="text-sm text-muted">Add someone by putting their email in ADMIN_EMAILS on your server. They become an admin the next time they sign in.</p></Section>
        </div>
      </div>
    </>
  );
}
