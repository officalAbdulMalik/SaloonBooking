import Link from "next/link";
import { HomeSearch } from "@/components/home-search";
import { Icon } from "@/components/icon";
import { LookCard } from "@/components/look-card";
import { Key, Ribbon } from "@/components/ribbon";
import { Footer, SplitDemo } from "@/components/site";
import { LinkButton, Photo } from "@/components/ui";
import { openPieces } from "@/lib/availability";
import { CATEGORIES, LOOKS } from "@/lib/looks";
import { areas, DEFAULT_SERVICE, HOME_TZ, nextDayWithRoom, serviceNames } from "@/lib/market";
import { addDays, clock, longDay, money, today } from "@/lib/time";

const STEPS = [
  { title: "Say when you can go", body: "Drag across the hours that suit you. Salons with no room in that window drop out.", pieces: [{ start: 780, end: 1020, kind: "wait" as const }] },
  { title: "Take an open piece", body: "Tap any green stretch. We fit the service to it and show the finish time and full price before you confirm.", pieces: [{ start: 600, end: 720, kind: "open" as const, label: "10:00" }, { start: 780, end: 840, kind: "mine" as const }, { start: 840, end: 960, kind: "open" as const }, { start: 1050, end: 1140, kind: "open" as const, label: "5:30" }] },
  { title: "Turn up, or move it", body: "Plans change. Slide your booking to another open piece from your phone, up to the salon’s cut-off.", pieces: [{ start: 600, end: 720, kind: "open" as const }, { start: 780, end: 840, kind: "wait" as const }, { start: 1020, end: 1080, kind: "mine" as const }, { start: 1080, end: 1170, kind: "open" as const }] },
];
const FAQ = [
  ["Do I pay when I book?", "Not at the moment. You pay at the salon, and you see the full price before you confirm."],
  ["What if I need to cancel?", "Move or cancel from My bookings. Each salon sets its own cut-off, shown before you confirm and on the booking itself."],
  ["What if nothing is open when I can go?", "Join the waitlist for that window. If a piece opens up, it appears in My bookings and we hold it for a few minutes."],
];

export default async function Home() {
  const [{ date, found }, names, places] = await Promise.all([nextDayWithRoom(), serviceNames(), areas()]);
  const first = today(HOME_TZ);
  const near = found.filter((f) => f.starts.length).slice(0, 3);
  const offered = new Set(names);
  return (
    <main id="main">
      <section className="wrap flex flex-wrap items-end gap-x-16 gap-y-6 pb-11 pt-10 sm:pt-16">
        <h1 className="min-w-0 flex-[3_1_520px] text-[clamp(44px,6.2vw,88px)] leading-none">Good hair, right when you’re free.</h1>
        <div className="flex flex-[1_1_300px] flex-col items-start gap-5 pb-2">
          <p className="text-[19px] text-muted">See every salon’s day as one line. Green is open. Take a piece of it and you’re booked.</p>
          <LinkButton kind="line" href="/looks">Browse looks</LinkButton>
        </div>
      </section>
      <section aria-label="Search" className="pb-20">
        <div className="wrap"><div className="relative h-[clamp(300px,40vw,560px)] overflow-hidden rounded-2xl"><Photo src="/photos/hero.jpg" alt="A stylist working on a client’s hair in a salon" pos="center 35%" sizes="1240px" priority /></div></div>
        <div className="wrap relative -mt-24"><HomeSearch services={names} areas={places} date={date} first={first} last={addDays(first, 56)} /></div>
      </section>

      {near.length > 0 && (
        <section className="wrap flex flex-col gap-7 pb-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-[clamp(30px,4vw,42px)]">Open {date === first ? "today" : `this ${longDay(date).split(" ")[0]}`}</h2>
            <Key items={[["open", "Open, tap to book"], ["taken", "Taken"]]} />
          </div>
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {near.map((s) => (
              <li key={s.id} className="card flex flex-col overflow-hidden">
                <div className="relative h-[220px]"><Photo src={s.photo} sizes="400px" /></div>
                <div className="flex flex-col gap-3.5 p-5">
                  <div className="flex justify-between gap-3">
                    <div>
                      <h3 className="text-[22px]">{s.name}</h3>
                      <p className="mt-1 text-[15px] text-muted">{s.area}</p>
                    </div>
                    {s.rating && <span className="inline-flex h-7 items-center gap-1 text-[15px] font-semibold"><Icon name="star" size={16} /><span className="sr-only">Rated</span>{s.rating.toFixed(1)}</span>}
                  </div>
                  <Link href={`/salons/${s.slug}/book?services=${s.serviceId}&date=${date}`} aria-label={`Book ${s.name}, first opening ${clock(s.starts[0])}`}>
                    <Ribbon hours pieces={openPieces(s.starts, s.minutes).map((p) => ({ ...p, kind: "open", label: clock(p.start) }))} />
                  </Link>
                  <div className="flex items-center justify-between gap-2 text-[15px]">
                    <span>{DEFAULT_SERVICE} from {money(s.fromCents)}</span>
                    <Link href={`/salons/${s.slug}`} className="inline-flex min-h-11 items-center font-semibold text-deep underline underline-offset-4">View salon</Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div><LinkButton kind="line" href="/find">See every salon</LinkButton></div>
        </section>
      )}

      <section className="border-y border-line">
        <div className="wrap flex flex-col gap-10 py-20">
          <h2 className="text-[clamp(30px,4vw,42px)]">Three moves to a booking</h2>
          <ol className="grid gap-10 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex flex-col gap-3.5">
                <div aria-hidden="true"><Ribbon pieces={s.pieces} height={44} /></div>
                <h3 className="text-2xl">{i + 1}. {s.title}</h3>
                <p className="text-[17px] text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="wrap flex flex-col gap-7 py-20">
        <div className="flex max-w-[560px] flex-col gap-3">
          <h2 className="text-[clamp(30px,4vw,42px)]">Start from a look</h2>
          <p className="text-lg text-muted">Don’t know what it’s called? Point at it. We’ll find who does it, how long it takes and who has room.</p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3">{LOOKS.map((l) => <LookCard key={l.key} look={l} />)}</div>
      </section>

      <section className="bg-ground">
        <div className="wrap flex flex-wrap gap-10 py-20">
          <h2 className="flex-[1_1_260px] text-[clamp(30px,4vw,42px)]">Everything on the menu</h2>
          <dl className="flex-[3_1_520px]">
            {CATEGORIES.map((c) => ({ ...c, services: c.services.filter((s) => offered.has(s)) })).filter((c) => c.services.length).map((c) => (
              <div key={c.name} className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-line py-3">
                <dt className="basis-[170px] text-[21px] font-semibold tracking-tight">{c.name}</dt>
                <dd className="flex flex-[1_1_300px] flex-wrap gap-x-5">
                  {c.services.map((s) => <Link key={s} href={`/find?service=${encodeURIComponent(s)}`} className="inline-flex min-h-11 items-center font-medium text-deep underline underline-offset-4">{s}</Link>)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="bg-ink text-white">
        <div className="wrap flex flex-wrap items-center gap-14 py-20">
          <div className="flex flex-[1_1_380px] flex-col items-start gap-5">
            <h2 className="text-[clamp(32px,4vw,44px)]">Run a salon? Your day has more room than it looks.</h2>
            <p className="text-lg text-[#cfd3d0]">Colour develops while your stylist waits. SaloonBooking knows which minutes are hands-on, and quietly opens the rest to short services that fit.</p>
            <LinkButton kind="white" href="/for-salons">See it for salons</LinkButton>
          </div>
          <div className="min-w-0 flex-[1_1_440px]"><SplitDemo dark /></div>
        </div>
      </section>

      <section className="wrap flex flex-wrap gap-10 py-20">
        <h2 className="flex-[1_1_260px] text-[clamp(30px,4vw,42px)]">Good to know</h2>
        <div className="flex-[2_1_520px]">
          {FAQ.map(([q, a], i) => (
            <details key={q} open={i === 0} className="border-t border-line py-1.5">
              <summary className="py-3.5 text-[19px] font-semibold">{q}</summary>
              <p className="max-w-[620px] pb-4 text-[17px] text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="wrap pb-20">
        <div className="flex flex-wrap overflow-hidden rounded-2xl bg-ink text-white">
          <div className="flex flex-[1_1_380px] flex-col items-start justify-center gap-6 p-[clamp(32px,5vw,72px)]">
            <h2 className="text-[clamp(36px,4.5vw,56px)]">There’s a chair open this week.</h2>
            <LinkButton kind="white" href="/find">Find a time</LinkButton>
          </div>
          <div className="relative min-h-[320px] flex-[1_1_380px]"><Photo src="/photos/cta.jpg" pos="center 40%" sizes="620px" /></div>
        </div>
      </section>
      <Footer />
    </main>
  );
}
