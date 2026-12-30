import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookBoard } from "@/components/book-board";
import { Icon } from "@/components/icon";
import { getDb } from "@/db";
import { currentUser } from "@/lib/auth";
import { paymentsOn } from "@/lib/env";
import { getSalon, openDays, workingDays } from "@/lib/market";
import { loadChairs, loadServices } from "@/lib/schedule";
import { addDays, isDate, today } from "@/lib/time";

export const metadata: Metadata = { title: "Book a time" };

export default async function Book({ params, searchParams }: PageProps<"/salons/[slug]/book">) {
  const salon = await getSalon((await params).slug);
  if (!salon) notFound();
  const q = await searchParams;
  const db = await getDb();
  const [user, chairs, menu] = await Promise.all([currentUser(), loadChairs(db, [salon.id]), loadServices(db, [salon.id])]);
  const first = today(salon.timezone);
  const last = addDays(first, salon.maxAheadDays);
  const asked = isDate(q.date) && q.date >= first && q.date <= last ? q.date : first;
  const list = workingDays(salon, chairs, 8, asked);
  const days = await openDays(salon, chairs, list);
  const services = String(q.services ?? "").split(",").filter((id) => menu.some((s) => s.id === id));
  const start = q.start === undefined ? null : Number(q.start);
  return (
    <main id="main" className="wrap-wide flex flex-col gap-2 pb-0 pt-3 lg:pb-16">
      <Link href={`/salons/${salon.slug}`} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-semibold text-muted hover:text-ink"><Icon name="left" size={18} />{salon.name}</Link>
      <BookBoard
        key={asked}
        salon={{ slug: salon.slug, name: salon.name, address: salon.address, cancelHours: salon.cancelHours, openDeveloping: salon.openDeveloping, autoConfirm: salon.autoConfirm, depositRule: paymentsOn() && salon.takesDeposits ? salon.depositRule : "none", depositCents: salon.depositCents }}
        menu={menu}
        chairs={chairs.map(({ id, name, title, photo, serviceIds }) => ({ id, name, title, photo, serviceIds }))}
        days={days}
        last={last}
        viaLink={q.via === "link"}
        me={user && { name: user.name, phone: user.phone }}
        initial={{ services, date: list[0] ?? asked, start: Number.isInteger(start) ? start : null, stylist: typeof q.stylist === "string" ? q.stylist : null, confirm: q.confirm === "1" }}
      />
    </main>
  );
}
