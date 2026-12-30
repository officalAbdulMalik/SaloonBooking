import type { Metadata } from "next";
import { DeskForm } from "@/components/desk-form";
import { Head } from "@/components/shell";
import { LinkButton } from "@/components/ui";
import { getDb } from "@/db";
import { requireSalon } from "@/lib/auth";
import { openDays } from "@/lib/market";
import { clientRows, nowIn } from "@/lib/panel";
import { loadChairs, loadServices } from "@/lib/schedule";
import { isDate } from "@/lib/time";

export const metadata: Metadata = { title: "New booking" };

export default async function NewBooking({ searchParams }: PageProps<"/panel/new">) {
  const { salon } = await requireSalon();
  const q = await searchParams;
  const db = await getDb();
  const { date: today } = nowIn(salon);
  const date = isDate(q.date) && q.date >= today ? q.date : today;
  const [chairs, menu, people] = await Promise.all([loadChairs(db, [salon.id]), loadServices(db, [salon.id]), clientRows(salon)]);
  const [day] = await openDays(salon, chairs, [date], { desk: true });
  const start = Number(q.start);
  return (
    <>
      <Head title="New booking"><LinkButton kind="ghost" href={`/panel/calendar?date=${date}`}>Back to calendar</LinkButton></Head>
      <DeskForm
        key={date}
        menu={menu}
        chairs={chairs.map(({ id, name, photo, serviceIds }) => ({ id, name, photo, serviceIds }))}
        day={day}
        today={today}
        people={people.map(({ id, name, phone }) => ({ id, name, phone }))}
        openDeveloping={salon.openDeveloping}
        initial={{ client: people.some((p) => p.id === q.client) ? String(q.client) : "", stylist: chairs.some((c) => c.id === q.stylist) ? String(q.stylist) : null, start: q.start && Number.isInteger(start) ? start : null, services: String(q.services ?? "").split(",").filter((id) => menu.some((s) => s.id === id)) }}
      />
    </>
  );
}
