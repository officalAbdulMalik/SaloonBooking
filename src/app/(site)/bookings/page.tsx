import type { Metadata } from "next";
import Link from "next/link";
import { answer, dropMine, leaveWaitlist } from "@/actions/customer";
import { StatusTag } from "@/components/booking-bits";
import { Icon } from "@/components/icon";
import { Ribbon } from "@/components/ribbon";
import { ActionForm, Submit } from "@/components/submit";
import { button, Empty, LinkButton, Photo } from "@/components/ui";
import { getDb } from "@/db";
import { unread } from "@/lib/chat";
import { depositOf } from "@/lib/payments";
import { requireUser } from "@/lib/auth";
import { visits, waiting } from "@/lib/people";
import { clock, dayMonthLong, longDay, money, toLocal } from "@/lib/time";

export const metadata: Metadata = { title: "My bookings" };

export default async function Bookings() {
  const user = await requireUser("/bookings");
  const db = await getDb();
  const queue = await waiting(user.id); // also lets go of anything that has run out
  const [all, news] = await Promise.all([visits(user.id), unread(db, { userId: user.id })]);
  const due = all.filter((v) => v.booking.status === "unpaid");
  const paid = await depositOf(db, due.map((v) => v.booking.id));
  const live = all.filter((v) => ["pending", "confirmed", "arrived"].includes(v.booking.status)).reverse();
  const past = all.filter((v) => !live.includes(v) && !due.includes(v));
  return (
    <main id="main" className="wrap-wide flex flex-col gap-10 py-8 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-[clamp(30px,4vw,44px)]">My bookings</h1><LinkButton kind="line" icon="chat" href="/messages">Messages{news ? ` (${news} new)` : ""}</LinkButton></div>
      {due.map(({ booking: b, salon }) => {
        const at = toLocal(b.startsAt, salon.timezone);
        return (
          <section key={b.id} aria-label="Waiting for payment" className="flex flex-wrap items-center gap-4 rounded-xl bg-warn p-5 text-warnink">
            <p className="min-w-0 flex-[1_1_280px]"><strong className="font-semibold">Pay {b.depositCents < b.totalCents ? "the deposit " : ""}to keep {longDay(at.date)}, {clock(at.min)}</strong><br />{b.title} at {salon.name}. Held until {clock(toLocal(b.payBy!, salon.timezone).min)}.</p>
            {paid.has(b.id) && <a className={button()} href={paid.get(b.id)!.url}>Pay {money(b.depositCents)}</a>}
            <form action={dropMine}><input type="hidden" name="ref" value={b.ref} /><Submit kind="ghost">Let it go</Submit></form>
          </section>
        );
      })}
      <section aria-label="Coming up" className="flex flex-col gap-5">
        {live.map(({ booking: b, salon, stylist }) => {
          const at = toLocal(b.startsAt, salon.timezone);
          const end = at.min + (b.endsAt.getTime() - b.startsAt.getTime()) / 60000;
          return (
            <article key={b.id} className="card grid overflow-hidden md:grid-cols-[320px_1fr]">
              <div className="relative min-h-[180px]"><Photo src={salon.photo} sizes="340px" /></div>
              <div className="flex flex-col gap-5 p-5 sm:p-7">
                <div className="flex flex-wrap justify-between gap-3">
                  <div><h2 className="text-[clamp(24px,3vw,32px)]">{longDay(at.date)}, {clock(at.min)}</h2><p className="mt-1.5 text-[17px] text-muted">{b.title} with {stylist.name.split(" ")[0]} at {salon.name}</p></div>
                  <StatusTag status={b.status} />
                </div>
                <Ribbon hours height={44} pieces={[{ start: at.min, end, kind: "mine", label: `${clock(at.min)} to ${clock(end)}` }]} />
                <div className="flex flex-wrap gap-2"><LinkButton href={`/bookings/${b.ref}`}>View, move or cancel</LinkButton></div>
              </div>
            </article>
          );
        })}
        {!live.length && <div className="card px-6"><Empty title="Nothing booked yet"><p>Find an open piece that suits your day.</p><LinkButton href="/find">Find a time</LinkButton></Empty></div>}
      </section>
      {queue.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-[26px]">Waiting for a gap</h2>
          {queue.map(({ entry: w, salon, service }) => {
            const offer = w.status === "offered" && w.offerStartsAt ? toLocal(w.offerStartsAt, salon.timezone) : null;
            const until = w.offerExpiresAt ? toLocal(w.offerExpiresAt, salon.timezone).min : 0;
            return (
              <div key={w.id} className={`card grid items-center gap-4 p-5 lg:grid-cols-[1fr_1.4fr_auto] lg:gap-6 ${offer ? "border-open bg-pale" : ""}`}>
                <div>
                  <strong className="text-lg font-semibold">{offer ? `${clock(offer.min)} just opened at ${salon.name}` : `${salon.name}, ${service.name.toLowerCase()}`}</strong>
                  <p className="text-muted">{longDay(w.day)}, {offer ? `${service.name.toLowerCase()}. Held for you until ${clock(until)}.` : `${clock(w.fromMin)} to ${clock(w.toMin)}`}</p>
                </div>
                <Ribbon height={36} pieces={offer ? [{ start: offer.min, end: offer.min + service.applyMin + service.developMin + service.finishMin, kind: "open", label: clock(offer.min) }] : [{ start: w.fromMin, end: w.toMin, kind: "wait", label: "Waiting" }]} />
                {offer ? (
                  <ActionForm action={answer} className="flex flex-wrap gap-2">
                    <input type="hidden" name="id" value={w.id} />
                    <Submit name="take" value="yes">Take it</Submit>
                    <Submit kind="ghost" name="take" value="no">No thanks</Submit>
                  </ActionForm>
                ) : (
                  <form action={leaveWaitlist}><input type="hidden" name="id" value={w.id} /><Submit kind="line">Leave waitlist</Submit></form>
                )}
              </div>
            );
          })}
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h2 className="mb-3 text-[26px]">Been and gone</h2>
          <ul>
            {past.map(({ booking: b, salon, stylist, reviewed }) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line py-3.5">
                <span className="relative size-14 flex-none overflow-hidden rounded-lg"><Photo src={salon.photo} sizes="56px" /></span>
                <div className="min-w-0 flex-[1_1_200px]">
                  <Link href={`/bookings/${b.ref}`} className="text-[17px] font-semibold underline-offset-4 hover:underline">{salon.name}</Link>
                  <div className="text-muted">{b.title} with {stylist.name.split(" ")[0]}{b.status === "cancelled" ? ", cancelled" : b.status === "no_show" ? ", missed" : ""}</div>
                </div>
                <span className="w-28 text-muted">{dayMonthLong(toLocal(b.startsAt, salon.timezone).date)}</span>
                <strong className="w-14 font-semibold">{money(b.totalCents)}</strong>
                <div className="flex gap-2">
                  {b.status === "done" && (reviewed ? <span className="inline-flex min-h-11 items-center gap-1.5 px-3 text-[15px] font-semibold text-deep"><Icon name="check" size={18} />Reviewed</span> : <LinkButton kind="ghost" href={`/bookings/${b.ref}#review`}>Review</LinkButton>)}
                  <LinkButton kind="line" href={`/salons/${salon.slug}/book?services=${b.serviceIds.join(",")}`}>Book again</LinkButton>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
