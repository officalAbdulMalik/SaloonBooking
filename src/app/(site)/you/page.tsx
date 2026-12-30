import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { signOut } from "@/actions/auth";
import { saveHair, savePhoto, savePrefs, saveProfile } from "@/actions/customer";
import { PhotoForm } from "@/components/photo-form";
import { ActionForm, Submit } from "@/components/submit";
import { Avatar, Label, LinkButton, Photo, Section, Toggle } from "@/components/ui";
import { getDb } from "@/db";
import { salons, saved } from "@/db/schema";
import { invitesFor, mySalon, requireUser } from "@/lib/auth";
import { LOOKS } from "@/lib/looks";

export const metadata: Metadata = { title: "Your profile" };
const HAIR = [["type", "Type", "Straight, thick"], ["lastColour", "Last colour", "Box dye, September"], ["patchTest", "Patch test", "Clear, 12 January"], ["allergies", "Allergies", "None noted"], ["chair", "In the chair", "Happy with quiet"]] as const;

export default async function You() {
  const user = await requireUser("/you");
  const db = await getDb();
  const [mine, panel, invites] = await Promise.all([db.select().from(saved).where(eq(saved.userId, user.id)), mySalon(user.id), invitesFor(user.email)]);
  const looks = LOOKS.filter((l) => mine.some((m) => m.kind === "look" && m.key === l.key));
  const slugs = mine.filter((m) => m.kind === "salon").map((m) => m.key);
  const places = slugs.length ? (await db.select().from(salons).where(eq(salons.status, "live"))).filter((s) => slugs.includes(s.slug)) : [];
  return (
    <main id="main" className="wrap-wide flex flex-col gap-11 py-8 pb-16">
      <div className="flex flex-wrap items-center gap-5">
        <Avatar name={user.name || user.email} photo={user.photo} size={88} />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-[clamp(30px,4vw,44px)]">{user.name || "Your profile"}</h1>
          <p className="break-words text-muted">{user.email}{user.area && `, near ${user.area}`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {panel && <LinkButton kind="line" href="/panel" icon="store">Salon panel</LinkButton>}
          {user.role === "admin" && <LinkButton kind="line" href="/admin" icon="grid">Admin panel</LinkButton>}
          <form action={signOut}><Submit kind="ghost" icon="out">Sign out</Submit></form>
        </div>
      </div>
      {invites.length > 0 && <p className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-pale p-5"><strong className="font-semibold">{invites[0].salon.name} invited you to join their team</strong><LinkButton href="/invite">See invitation</LinkButton></p>}
      <section className="flex flex-col gap-4">
        <h2 className="text-[28px]">Saved looks</h2>
        {looks.length ? (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">{looks.map((l) => <li key={l.key}><Link href={`/looks/${l.key}`} className="flex flex-col gap-2 font-semibold"><span className="relative block h-[240px] overflow-hidden rounded-[10px]"><Photo src={l.photo} pos={l.pos} sizes="320px" /></span>{l.name}</Link></li>)}</ul>
        ) : <p className="text-muted">Nothing saved yet. <Link href="/looks" className="font-semibold text-deep underline underline-offset-4">Browse looks</Link> and tap Save on the ones you like.</p>}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="text-[28px]">Saved salons</h2>
        {places.length ? (
          <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">{places.map((s) => <li key={s.id}><Link href={`/salons/${s.slug}`} className="card flex items-center gap-3.5 p-3 hover:border-edge"><span className="relative size-[72px] flex-none overflow-hidden rounded-lg"><Photo src={s.photo} sizes="72px" /></span><span><strong className="block text-[17px] font-semibold">{s.name}</strong><span className="text-[15px] text-muted">{s.area}</span></span></Link></li>)}</ul>
        ) : <p className="text-muted">Tap Save on a salon’s page to keep it here.</p>}
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Section title="Your details">
          <PhotoForm action={savePhoto} spot="me" label={user.photo ? "Change photo" : "Add a photo"} remove={user.photo ?? undefined} removeLabel="Remove your photo" />
          <ActionForm action={saveProfile} label="Your details">
            <Label label="Name"><input name="name" className="field" defaultValue={user.name} autoComplete="name" required minLength={2} maxLength={80} /></Label>
            <Label label="Mobile number"><input name="phone" type="tel" className="field" defaultValue={user.phone} autoComplete="tel" maxLength={30} /></Label>
            <Label label="Your area"><input name="area" className="field" defaultValue={user.area} maxLength={80} /></Label>
            <Submit kind="line" className="self-start">Save details</Submit>
          </ActionForm>
        </Section>
        <Section title="Hair notes">
          <p className="-mt-2 text-muted">Shared with a salon only when you book there.</p>
          <ActionForm action={saveHair} label="Hair notes">
            {HAIR.map(([k, label, ph]) => <Label key={k} label={label}><input name={k} className="field" defaultValue={user.hair[k] ?? ""} placeholder={ph} maxLength={k === "allergies" ? 200 : 80} /></Label>)}
            <Submit kind="line" className="self-start">Save hair notes</Submit>
          </ActionForm>
        </Section>
        <Section title="Messages from us">
          <p className="-mt-2 text-muted">By email. You always hear about changes to a booking.</p>
          <ActionForm action={savePrefs} label="Messages from us" className="flex flex-col gap-3">
            <div>
              <Toggle name="reminders" label="Booking reminders" hint="The day before" defaultChecked={user.prefs.reminders} />
              <Toggle name="waitlist" label="Waitlist openings" hint="The moment a gap appears" defaultChecked={user.prefs.waitlist} />
              <Toggle name="trim" label="Time for a trim" hint="Six weeks after your last visit" defaultChecked={user.prefs.trim} />
            </div>
            <Submit kind="line" className="self-start">Save choices</Submit>
          </ActionForm>
        </Section>
      </div>
      <p className="text-[15px] text-muted">Leaving? <Link href="/delete-account" className="font-semibold text-deep underline underline-offset-4">Delete your account</Link></p>
    </main>
  );
}
