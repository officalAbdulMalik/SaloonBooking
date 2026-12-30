import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, ne } from "drizzle-orm";
import { startChat } from "@/actions/customer";
import { Icon } from "@/components/icon";
import { Hours, rangeFor, Ribbon } from "@/components/ribbon";
import { SaveButton } from "@/components/save-button";
import { Submit } from "@/components/submit";
import { Avatar, LinkButton, Photo } from "@/components/ui";
import { getDb } from "@/db";
import { bookings, reviews, users } from "@/db/schema";
import { currentUser } from "@/lib/auth";
import { paymentsOn } from "@/lib/env";
import { getSalon, openWeek, ratings, workingDays } from "@/lib/market";
import { isSaved } from "@/lib/people";
import { loadChairs, loadServices } from "@/lib/schedule";
import { clock, dayMonthLong, length, money, shortDay, today, toLocal, weekday } from "@/lib/time";

export async function generateMetadata({ params }: PageProps<"/salons/[slug]">): Promise<Metadata> {
  const salon = await getSalon((await params).slug);
  return { title: salon?.name, description: salon?.about };
}
const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default async function SalonPage({ params }: PageProps<"/salons/[slug]">) {
  const salon = await getSalon((await params).slug);
  if (!salon) notFound();
  const db = await getDb();
  const user = await currentUser();
  const [chairs, menu, stars, saved, said] = await Promise.all([
    loadChairs(db, [salon.id]),
    loadServices(db, [salon.id]),
    ratings(),
    isSaved(user, "salon", salon.slug),
    db.select({ r: reviews, name: users.name, title: bookings.title }).from(reviews).innerJoin(bookings, eq(bookings.id, reviews.bookingId)).leftJoin(users, eq(users.id, reviews.userId)).where(and(eq(reviews.salonId, salon.id), ne(reviews.status, "removed"))).orderBy(desc(reviews.createdAt)).limit(40),
  ]);
  const week = await openWeek(salon, chairs, menu, workingDays(salon, chairs, 5));
  const range = rangeFor(chairs.flatMap((c) => Object.values(c.hours)));
  const star = stars.get(salon.id);
  const hours = WEEK.map((name, w) => {
    const h = chairs.map((c) => c.hours[w]).filter(Boolean);
    return { name, w, text: h.length ? `${clock(Math.min(...h.map((x) => x.start)))} to ${clock(Math.max(...h.map((x) => x.end)))}` : "Closed" };
  });
  const now = weekday(today(salon.timezone));
  const groups = [...Map.groupBy(menu, (s) => s.category)];
  const quotes = said.filter((x) => x.r.body || x.r.photo).slice(0, 4);
  const asks = paymentsOn() && salon.takesDeposits && salon.depositRule !== "none" ? `${salon.depositRule === "all" ? "Each visit" : "Visits over 90 minutes"} ask for a ${money(salon.depositCents)} deposit, taken off your total.` : "";
  const book = `/salons/${salon.slug}/book`;
  return (
    <main id="main" className="wrap-wide pb-16 pt-6">
      <div className="grid gap-3 md:grid-cols-3">
        {[salon.photo, ...salon.gallery].slice(0, 3).map((p, i) => <div key={i} className={`relative h-[260px] overflow-hidden rounded-xl md:h-[400px] ${i ? "hidden md:block" : ""}`}><Photo src={p} alt={i ? "" : `Inside ${salon.name}`} sizes="(min-width: 768px) 440px, 100vw" priority={!i} /></div>)}
      </div>
      <div className="mt-7 grid items-start gap-10 lg:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-11">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-2.5">
              <h1 className="text-[clamp(36px,4.4vw,52px)]">{salon.name}</h1>
              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-muted">
                {star && <span className="inline-flex items-center gap-1.5 font-semibold text-ink"><Icon name="star" size={18} />{star.score.toFixed(1)} from {star.count} {star.count === 1 ? "review" : "reviews"}</span>}
                <span className="inline-flex items-center gap-1.5"><Icon name="pin" size={18} />{salon.address}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2"><form action={startChat}><input type="hidden" name="salon" value={salon.slug} /><Submit kind="line" icon="chat">Message</Submit></form><SaveButton kind="salon" id={salon.slug} saved={saved} /></div>
          </div>
          <section className="flex flex-col gap-5">
            <h2 className="text-[30px]">Services</h2>
            {groups.map(([g, list]) => (
              <div key={g}>
                <h3 className="mb-1 text-base tracking-normal text-muted">{g}</h3>
                <ul>
                  {list.map((s) => (
                    <li key={s.id} className="flex items-center gap-x-4 border-t border-line py-2.5 sm:gap-x-5">
                      <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center"><strong className="flex-1 text-lg font-semibold">{s.name}</strong><span className="text-[15px] text-muted sm:w-[100px]">{length(s.applyMin + s.developMin + s.finishMin)}</span></div>
                      <strong className="w-14 font-semibold">{money(s.priceCents)}</strong>
                      <LinkButton kind="line" href={`${book}?services=${s.id}`} aria-label={`Book ${s.name}`}>Book</LinkButton>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
          <section className="flex flex-col gap-4">
            <h2 className="text-[30px]">The chairs</h2>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {chairs.map((c) => (
                <li key={c.id} className="flex flex-col gap-2">
                  <div className="relative flex h-[200px] items-center justify-center overflow-hidden rounded-[10px] bg-ground">{c.photo ? <Photo src={c.photo} sizes="220px" /> : <Avatar name={c.name} size={84} />}</div>
                  <div><strong className="text-[17px] font-semibold">{c.name}</strong><div className="text-[15px] text-muted">{c.title}</div></div>
                </li>
              ))}
            </ul>
          </section>
          {salon.gallery.length > (salon.photo ? 0 : 1) && (
            <section className={`flex flex-col gap-4 ${salon.gallery.length <= 2 ? "md:hidden" : ""}`}>
              <h2 className="text-[30px]">Their work</h2>
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">{salon.gallery.map((g, i) => <li key={g} className="relative h-[200px] overflow-hidden rounded-[10px]"><Photo src={g} alt={`Work from ${salon.name}, photo ${i + 1}`} sizes="300px" /></li>)}</ul>
            </section>
          )}
          {quotes.length > 0 && (
            <section className="flex flex-col gap-4">
              <h2 className="text-[30px]">Reviews</h2>
              <ul className="grid gap-8 sm:grid-cols-2">
                {quotes.map(({ r, name, title }) => (
                  <li key={r.id} className="flex flex-col gap-2">
                    <strong className="font-semibold">{name?.split(" ")[0] || "A customer"}, {title.charAt(0).toLowerCase() + title.slice(1)}</strong>
                    {r.body && <p className="text-[17px]">{r.body}</p>}
                    {r.photo && <span className="relative block h-[180px] w-[150px] overflow-hidden rounded-xl"><Photo src={r.photo} alt={`Photo from ${name?.split(" ")[0] || "a customer"}`} sizes="150px" /></span>}
                    <span className="text-sm text-muted">{r.rating} out of 5, {dayMonthLong(toLocal(r.createdAt, salon.timezone).date)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside className="flex flex-col gap-5">
          <div className="card flex flex-col gap-4 p-6">
            <h2 className="text-[22px]">Open pieces</h2>
            {week.map((d) => (
              <Link key={d.date} href={`${book}?date=${d.date}`} className="flex items-center gap-3.5">
                <span className="w-[58px] flex-none whitespace-nowrap text-[15px] font-semibold">{shortDay(d.date)}</span>
                <span className="min-w-0 flex-1"><Ribbon height={32} range={range} pieces={d.pieces.map((p) => ({ ...p, kind: "open" }))} /></span>
              </Link>
            ))}
            <Hours range={range} className="pl-[72px]" />
            <LinkButton href={book} className="min-h-[50px]">Book a time</LinkButton>
            <p className="text-[15px] text-muted">Free to move or cancel until {salon.cancelHours} hours before.{asks && ` ${asks}`}</p>
          </div>
          <div className="card p-6">
            <h2 className="mb-2.5 text-[22px]">Hours</h2>
            <dl className="flex flex-col gap-2">{[...hours.slice(1), hours[0]].map((h) => <div key={h.name} className={`flex justify-between ${h.w === now ? "font-semibold" : ""}`}><dt>{h.name}</dt><dd className="tabular-nums">{h.text}</dd></div>)}</dl>
          </div>
          {salon.about && <div className="card p-6"><h2 className="mb-2.5 text-[22px]">Good to know</h2><p className="text-muted">{salon.about}</p></div>}
        </aside>
      </div>
    </main>
  );
}
