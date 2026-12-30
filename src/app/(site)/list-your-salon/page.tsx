import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { listSalon } from "@/actions/customer";
import { Footer } from "@/components/site";
import { ActionForm, Submit } from "@/components/submit";
import { Label, LinkButton } from "@/components/ui";
import { currentUser, mySalon } from "@/lib/auth";
import { CATEGORY_NAMES } from "@/lib/looks";
import { HOME_TZ } from "@/lib/market";

export const metadata: Metadata = { title: "List your salon" };
const NEXT = [["We look at your details", "A person checks each salon before it goes live."], ["You set up your panel", "Add services, prices and hours for each chair. You can start straight away."], ["Your page opens", "Once approved, people nearby see your open pieces and book them."]];

export default async function ListSalon() {
  const user = await currentUser();
  if (user && (await mySalon(user.id))) redirect("/panel");
  const zones = Intl.supportedValuesOf("timeZone");
  return (
    <main id="main">
      <div className="wrap grid items-start gap-12 py-12 sm:py-16 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-8">
          <div><h1 className="text-[clamp(38px,4.6vw,60px)]">Tell us about your salon</h1><p className="mt-3.5 text-lg text-muted">Rough answers are fine. You can change everything later in your panel.</p></div>
          {user ? (
            <ActionForm action={listSalon} label="List your salon" className="flex flex-col gap-8">
              <fieldset className="grid gap-4 sm:grid-cols-2">
                <legend className="mb-4 text-2xl font-semibold tracking-tight">The basics</legend>
                <Label label="Salon name"><input name="name" className="field" autoComplete="organization" required minLength={2} maxLength={80} /></Label>
                <Label label="Your name"><input name="yourName" className="field" defaultValue={user.name} autoComplete="name" required minLength={2} maxLength={80} /></Label>
                <Label label="Address" className="sm:col-span-2"><input name="address" className="field" placeholder="Street and town" autoComplete="street-address" required minLength={4} maxLength={200} /></Label>
                <Label label="Area" hint="How people nearby would say it"><input name="area" className="field" required minLength={2} maxLength={80} /></Label>
                <Label label="Salon phone"><input name="phone" type="tel" className="field" autoComplete="tel" maxLength={30} /></Label>
                <Label label="Time zone" className="sm:col-span-2"><select name="timezone" className="field" defaultValue={HOME_TZ}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}</select></Label>
              </fieldset>
              <fieldset>
                <legend className="mb-4 text-2xl font-semibold tracking-tight">What you do</legend>
                <div className="flex flex-wrap gap-2">{CATEGORY_NAMES.map((c) => <label key={c} className="inline-flex min-h-12 items-center gap-2.5 rounded-lg border border-edge px-4 font-semibold has-[:checked]:border-open has-[:checked]:bg-pale"><input type="checkbox" name="categories" value={c} />{c}</label>)}</div>
              </fieldset>
              <Label label="Good to know, if anything" hint="Access, parking, patch tests. Shown on your page"><textarea name="about" rows={3} maxLength={600} className="field h-auto py-3" /></Label>
              <Submit className="min-h-[52px] self-start px-8">Send for approval</Submit>
            </ActionForm>
          ) : (
            <div className="card flex flex-col items-start gap-4 p-6"><h2 className="text-2xl">First, sign in</h2><p className="text-muted">That way the salon is yours to manage. It takes one emailed code, and you come straight back here.</p><LinkButton href="/sign-in?next=/list-your-salon">Sign in or create an account</LinkButton></div>
          )}
        </div>
        <aside className="rounded-xl bg-ground p-6"><h2 className="mb-4 text-[22px]">What happens next</h2><ol className="flex flex-col gap-5">{NEXT.map(([a, b], i) => <li key={a} className="flex gap-3.5"><span className="flex size-8 flex-none items-center justify-center rounded-lg bg-ink text-sm font-semibold text-white">{i + 1}</span><div><strong className="font-semibold">{a}</strong><p className="text-muted">{b}</p></div></li>)}</ol></aside>
      </div>
      <Footer />
    </main>
  );
}
