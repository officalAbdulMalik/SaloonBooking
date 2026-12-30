import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { checkPayment, dropMine, moveMine, startChat } from "@/actions/customer";
import { CancelForm, Directions, StatusTag } from "@/components/booking-bits";
import { Icon } from "@/components/icon";
import { MoveBoard } from "@/components/move-board";
import { ActionRefresh } from "@/components/action-refresh";
import { ReviewForm } from "@/components/review-form";
import { Ribbon } from "@/components/ribbon";
import { TipForm } from "@/components/tip-form";
import { Submit } from "@/components/submit";
import { button, LinkButton, Photo } from "@/components/ui";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { freeToChange, isUpcoming } from "@/lib/booking";
import { openDays, workingDays } from "@/lib/market";
import { canTip, depositOf, heldOf, returnedOf, tipsOf } from "@/lib/payments";
import { visits } from "@/lib/people";
import { loadChairs } from "@/lib/schedule";
import { clock, dayMonthLong, longDay, money, toLocal, weekdayName } from "@/lib/time";

export const metadata: Metadata = { title: "Your booking" };

export default async function BookingPage({ params, searchParams }: PageProps<"/bookings/[ref]">) {
  const { ref } = await params;
  const user = await requireUser(`/bookings/${ref}`);
  const [v] = await visits(user.id, ref);
  if (!v) notFound();
  const { booking: b, salon, stylist } = v;
  const q = await searchParams;
  const deposit = (await depositOf(await getDb(), [b.id])).get(b.id);
  if (b.status === "unpaid") {
    const at = toLocal(b.startsAt, salon.timezone);
    const back = typeof q.paid === "string" ? q.paid : null;
    return (
      <main id="main" className="wrap flex max-w-[720px] flex-col items-start gap-6 py-12 pb-20">
        {back && <ActionRefresh action={checkPayment.bind(null, back)} />}
        <h1 className="text-[clamp(34px,4.4vw,52px)]">{back ? "Checking your payment" : `Pay${b.depositCents < b.totalCents ? " the deposit" : ""} to keep ${clock(at.min)}`}</h1>
        <p className="text-lg text-muted">{b.title} with {stylist.name} at {salon.name}, {longDay(at.date)}, {clock(at.min)}.</p>
        {back ? <p role="status">This usually takes a few seconds. If you paid, your time is safe.</p> : (
          <>
            <p>We’re holding this time for you until {clock(toLocal(b.payBy!, salon.timezone).min)}. {b.depositCents < b.totalCents ? `The ${money(b.depositCents)} comes off your total at the salon.` : "There’s nothing more to pay on the day."}</p>
            <div className="flex flex-wrap gap-2">{deposit && <a className={button()} href={deposit.url}>Pay {money(b.depositCents)}</a>}<form action={dropMine}><input type="hidden" name="ref" value={b.ref} /><Submit kind="ghost">Let it go</Submit></form></div>
          </>
        )}
      </main>
    );
  }
  const fresh = q.new === "1" || typeof q.paid === "string";
  const paid = heldOf(deposit);
  const back = returnedOf(deposit);
  const word = b.depositCents < b.totalCents ? "deposit " : "";
  const tipped = (await tipsOf(await getDb(), [b.id])).get(b.id) ?? 0;
  const tippable = canTip(b, salon, tipped);
  const who = stylist.name.split(" ")[0];
  const at = toLocal(b.startsAt, salon.timezone);
  const end = toLocal(b.endsAt, salon.timezone).min;
  const upcoming = isUpcoming(b);
  const canChange = upcoming && freeToChange(b, salon);
  const chairs = canChange && salon.status === "live" ? (await loadChairs(await getDb(), [salon.id])).filter((c) => c.id === b.stylistId) : [];
  const days = chairs.length ? await openDays(salon, chairs, workingDays(salon, chairs, 8), { ignore: b.id }) : [];
  const title = upcoming
    ? fresh ? (b.status === "pending" ? `${weekdayName(at.date)} at ${clock(at.min)}. Sent to the salon.` : `${weekdayName(at.date)} at ${clock(at.min)}. The chair’s yours.`) : `${longDay(at.date)}, ${clock(at.min)}`
    : `${b.title} at ${salon.name}`;
  return (
    <main id="main" className="wrap-wide grid items-start gap-8 py-6 pb-16 md:grid-cols-[2fr_3fr] md:gap-12 md:py-10">
      <div className="relative h-[200px] overflow-hidden rounded-2xl md:sticky md:top-6 md:h-[560px]"><Photo src={salon.photo} sizes="(min-width: 768px) 540px, 100vw" priority /></div>
      <div className="flex min-w-0 flex-col gap-8">
        <div className="flex flex-col gap-3">
          {fresh && upcoming ? <span className="flex items-center gap-2 font-semibold text-deep"><Icon name="check" />{b.status === "pending" ? "Request sent" : "Booked"}, reference {b.ref}</span> : <div className="flex items-center gap-3"><StatusTag status={b.status} /><span className="text-muted">Reference {b.ref}</span></div>}
          <h1 className="text-[clamp(34px,4.4vw,56px)]">{title}</h1>
          <p className="text-lg text-muted">{upcoming ? `${b.title} at ${salon.name}` : `${longDay(at.date)}, ${clock(at.min)}`}</p>
        </div>
        <Ribbon hours height={52} pieces={[{ start: at.min, end, kind: "mine", label: `${clock(at.min)} to ${clock(end)}` }]} />
        <dl className="grid gap-5 sm:grid-cols-3">
          <div><dt className="font-semibold">Where</dt><dd className="text-muted">{salon.name}<br />{salon.address}</dd></div>
          <div><dt className="font-semibold">With</dt><dd className="text-muted">{stylist.name}<br />{upcoming ? "Done by" : "Finished at"} {clock(end)}</dd></div>
          <div><dt className="font-semibold">{upcoming ? "To pay" : "Price"}</dt><dd className="text-muted">{upcoming ? (paid < b.totalCents ? <>{money(b.totalCents - paid)} at the salon</> : "Nothing on the day") : money(b.totalCents)}{paid > 0 && <><br />{money(paid)} {back ? "kept by the salon" : `${word}paid`}</>}{back > 0 && <><br />{money(back)} {paid ? "" : word}{deposit?.status === "refunded" ? "sent back" : "on its way back"}</>}{tipped > 0 && <><br />{money(tipped)} tip paid</>}</dd></div>
        </dl>
        {upcoming ? (
          <div className="flex flex-wrap gap-2">
            <a className={button()} href={`/bookings/${b.ref}/calendar`}><Icon name="cal" size={18} />Add to calendar</a>
            <Directions salon={salon} />
            <form action={startChat}><input type="hidden" name="salon" value={salon.slug} /><Submit kind="line" icon="chat">Message the salon</Submit></form>
            <CancelForm refCode={b.ref} late={!canChange} keeps={paid > 0 && b.status === "confirmed" ? money(Math.min(paid, deposit?.keepCents ?? paid)) : undefined} whole={paid > 0 ? money(paid) : undefined} />
          </div>
        ) : (
          <div><LinkButton kind="line" href={`/salons/${salon.slug}/book?services=${b.serviceIds.join(",")}`}>Book again</LinkButton></div>
        )}
        {upcoming && salon.about && <div className="rounded-xl bg-ground p-5"><strong className="font-semibold">Before you come</strong><p className="mt-1 text-muted">{salon.about}</p></div>}
        {days.length > 0 && (
          <section className="card flex flex-col gap-4 p-5 sm:p-6">
            <h2 className="text-[22px]">Need to move it? Take another open piece</h2>
            <MoveBoard action={moveMine} refCode={b.ref} parts={b.parts} days={days} chairs={chairs.map(({ id, name, photo }) => ({ id, name, photo }))} openDeveloping={salon.openDeveloping} />
            <p className="text-[15px] text-muted">Free to move or cancel until {salon.cancelHours} hours before. To change the services or stylist, <Link className="underline underline-offset-4" href={`/salons/${salon.slug}/book`}>book a new time</Link> and cancel this one.</p>
          </section>
        )}
        {upcoming && !canChange && <p className="text-muted">It’s past the salon’s {salon.cancelHours} hour cut-off for moving this online. Call them{salon.phone ? ` on ${salon.phone}` : ""} instead.</p>}
        {b.status === "done" && (
          <section id="review" className="card flex flex-col gap-4 p-5 sm:p-6">
            <h2 className="text-[22px]">Your review</h2>
            {v.reviewed ? <p className="text-muted">Thanks, you reviewed this visit. It helps the next person choose.</p> : <ReviewForm refCode={b.ref} who={tippable ? who : undefined} />}
            {tippable && typeof q.paid === "string" && <><ActionRefresh action={checkPayment.bind(null, q.paid)} /><p role="status">Checking your tip. This usually takes a few seconds.</p></>}
            {v.reviewed && tippable && typeof q.paid !== "string" && <TipForm refCode={b.ref} who={who} />}
            {tipped > 0 && <p className="text-muted">You tipped {who} {money(tipped)}. Thank you.</p>}
          </section>
        )}
        {b.note && <p className="text-muted">Your note: {b.note}</p>}
        <p className="text-sm text-muted">Booked {dayMonthLong(toLocal(b.createdAt, salon.timezone).date)}</p>
      </div>
    </main>
  );
}
