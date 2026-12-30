import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Hours, Ribbon, type Piece } from "@/components/ribbon";
import { Footer, SplitDemo } from "@/components/site";
import { Avatar, LinkButton, Photo, Tag } from "@/components/ui";
import { settings } from "@/lib/admin";
import { money } from "@/lib/time";
import { Icon } from "@/components/icon";

export const metadata: Metadata = { title: "For salons", description: "Fill the open minutes in your salon’s day, including the ones inside a colour appointment." };
const p = (a: number, b: number, kind: Piece["kind"], label?: string): Piece => ({ start: a * 60, end: b * 60, kind, label });
const DAY: [string, Piece[]][] = [
  ["Ama", [p(9.5, 10.5, "open", "9:30"), p(10.5, 12, "work", "Noor A."), p(13, 13.75, "work", "Maya T."), p(13.75, 14.33, "dev"), p(14.33, 15.75, "work", "Maya T."), p(15.75, 16.5, "open", "3:45"), p(16.5, 18, "work", "Ines R."), p(18, 19, "open", "6:00")]],
  ["Leo", [p(9, 9.75, "work", "Dan P."), p(9.75, 10.5, "work", "Sol W."), p(11, 13, "open", "11:00"), p(13, 13.75, "work", "Omar H."), p(13.75, 14.25, "work"), p(15, 20, "open", "3:00")]],
  ["Priya", [p(9, 12, "open", "9:00"), p(12, 13.25, "work", "Ada L."), p(13.25, 14.5, "work", "Wren C."), p(14.5, 16, "work", "Tess M."), p(16, 17.5, "open", "4:00"), p(17.5, 18.25, "work", "Juno S.")]],
  ["Freya", [p(9, 10, "work", "Bea O."), p(10, 10.75, "dev"), p(10.75, 12, "work", "Bea O."), p(13, 14, "work", "Cleo V."), p(14, 14.75, "dev"), p(14.75, 16, "work", "Cleo V."), p(16.5, 18.5, "open", "4:30")]],
];
const line = "flex items-center justify-between gap-3 border-t border-line py-3 first:border-0";
const FEATS: [string, string, ReactNode][] = [
  ["A waitlist that fills gaps itself", "When someone cancels, the next person who fits gets the offer and a few minutes to say yes. Then the one after.", <div key="w" className="card px-5 py-2">{([["Tess", "Restyle, any time after 3", "Accepted", "ok"], ["Jon", "Cut and finish, 4 to 6", "Offered next", "warn"], ["Mina", "Blow dry, evening", "In line", "quiet"]] as const).map(([a, b, c, t]) => <div key={a} className={line}><span><strong className="font-semibold">{a}</strong><span className="block text-[15px] text-muted">{b}</span></span><Tag tone={t}>{c}</Tag></div>)}</div>],
  ["Clients move themselves", "They slide to another open piece, inside the notice you set. Nobody has to ring the desk.", <Ribbon key="m" hours height={44} pieces={[p(10, 12, "open"), p(13, 14, "wait"), p(16, 17, "mine", "4:00"), p(17, 19, "open")]} />],
  ["Notes that follow the client", "Formula, patch tests, allergies and how chatty they feel, ready before they sit down.", <div key="n" className="card flex items-center gap-4 p-5"><Avatar name="Maya" photo="/photos/face-maya.jpg" size={64} /><div><strong className="font-semibold">Maya, first visit</strong><p className="text-[15px] text-muted">Box dye in September. Patch test clear on 12 January. Happy with quiet.</p></div></div>],
];
const PLANS: [string, string, string[]][] = [
  ["Solo", "One chair", ["Booking page and link", "Listing in search", "Client notes"]],
  ["Salon", "A team in one place", ["Everything in Solo", "Developing time booking", "Waitlist offers", "Team hours and pay", "Reports"]],
];
const STEPS = [["Tell us about the salon", "Address, what you do and how to reach you."], ["Set up your panel", "Add your services, prices and the hours for each chair while we look at your details."], ["Open your first week", "Once we’ve approved it, your page goes live and people can book."]];

export default async function ForSalons() {
  const s = await settings();
  const prices = [s.soloPriceCents, s.salonPriceCents];
  return (
    <main id="main">
      <section className="wrap grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-2">
        <div className="flex flex-col items-start gap-6">
          <h1 className="text-[clamp(42px,5.2vw,72px)] leading-[1.02]">Your day has more room than it looks.</h1>
          <p className="max-w-[520px] text-[19px] text-muted">SaloonBooking shows every open minute to people nearby who want one, including the ones hiding inside a colour appointment.</p>
          <div className="flex flex-wrap gap-3"><LinkButton href="/list-your-salon">List your salon</LinkButton><LinkButton kind="line" href="#pricing">See pricing</LinkButton></div>
        </div>
        <div className="relative h-[clamp(300px,36vw,480px)] overflow-hidden rounded-2xl"><Photo src="/photos/owner.jpg" alt="A stylist in their salon" pos="center 30%" sizes="620px" priority /></div>
      </section>
      <section className="wrap pb-20" aria-label="A salon’s day in the panel">
        <div className="card overflow-x-auto p-5 shadow-lift sm:p-7" tabIndex={0} role="region" aria-label="Example day">
          <div className="flex min-w-[760px] flex-col gap-2.5">
            <Hours className="pl-[72px]" />
            {DAY.map(([n, s]) => <div key={n} className="flex items-center gap-3"><strong className="w-[60px] flex-none font-semibold">{n}</strong><div className="min-w-0 flex-1"><Ribbon pieces={s} height={44} /></div></div>)}
          </div>
        </div>
      </section>
      <section className="bg-ground"><div className="wrap grid items-center gap-12 py-20 lg:grid-cols-2">
        <div className="flex flex-col gap-4"><h2 className="text-[clamp(30px,4vw,44px)]">Colour develops. Your stylist doesn’t have to wait.</h2><p className="text-lg text-muted">Tell us how long each stage takes. We keep the hands-on minutes closed and open the developing time to short services that fit, like a fringe trim or a brow tint. Turn it off whenever you like.</p></div>
        <SplitDemo />
      </div></section>
      <section className="wrap flex flex-col gap-10 py-20">
        <h2 className="max-w-[640px] text-[clamp(30px,4vw,44px)]">What runs quietly in the background</h2>
        {FEATS.map(([t, b, v]) => <div key={t} className="grid items-center gap-6 border-t border-line pt-10 lg:grid-cols-2 lg:gap-14"><div><h3 className="text-[28px]">{t}</h3><p className="mt-3 max-w-[480px] text-[17px] text-muted">{b}</p></div>{v}</div>)}
      </section>
      <section id="pricing" className="border-t border-line"><div className="wrap flex flex-col gap-8 py-20">
        <div><h2 className="text-[clamp(30px,4vw,44px)]">Pricing</h2><p className="mt-2 text-lg text-muted">Pay by the size of your salon. Change or leave any month.</p></div>
        <div className="grid gap-5 md:grid-cols-2">{PLANS.map(([n, s, l], i) => <div key={n} className={`card flex flex-col gap-5 p-7 ${i ? "border-2 border-ink" : ""}`}><div><h3 className="text-[28px]">{n}</h3><p className="text-muted">{s}</p></div>{prices[i] === null ? <p className="text-xl font-semibold"><a href="/help" className="underline underline-offset-4">Ask us for a price</a></p> : <p className="text-3xl font-semibold tracking-tight">{prices[i] ? money(prices[i]) : "Free"}{prices[i] ? <span className="text-base font-normal tracking-normal text-muted"> a month</span> : null}</p>}<ul className="flex flex-1 flex-col gap-2.5">{l.map((x) => <li key={x} className="flex gap-2.5"><Icon name="check" className="text-open" />{x}</li>)}</ul><LinkButton kind={i ? "solid" : "line"} href="/list-your-salon">Start with {n}</LinkButton></div>)}</div>
      </div></section>
      <section className="bg-ground"><div className="wrap flex flex-wrap gap-10 py-20">
        <h2 className="flex-[1_1_260px] text-[clamp(30px,4vw,44px)]">Getting listed</h2>
        <ol className="flex flex-[2_1_520px] flex-col gap-7">{STEPS.map(([a, b], i) => <li key={a} className="flex gap-5"><span className="flex size-10 flex-none items-center justify-center rounded-lg bg-ink font-semibold text-white">{i + 1}</span><div><h3 className="text-[22px]">{a}</h3><p className="mt-1 text-[17px] text-muted">{b}</p></div></li>)}</ol>
      </div></section>
      <section className="wrap py-20"><div className="flex flex-wrap overflow-hidden rounded-2xl bg-ink text-white">
        <div className="flex flex-[1_1_380px] flex-col items-start justify-center gap-6 p-[clamp(32px,5vw,72px)]"><h2 className="text-[clamp(34px,4.2vw,52px)]">Put your open minutes on the map.</h2><LinkButton kind="white" href="/list-your-salon">List your salon</LinkButton></div>
        <div className="relative min-h-[320px] flex-[1_1_380px]"><Photo src="/photos/salon-1.jpg" sizes="620px" /></div>
      </div></section>
      <Footer />
    </main>
  );
}
