import type { Metadata } from "next";
import { FindBoard } from "@/components/find-board";
import { areas, DEFAULT_SERVICE, findSalons, HOME_TZ, nextDayWithRoom, serviceNames } from "@/lib/market";
import { addDays, isDate, today } from "@/lib/time";

export const metadata: Metadata = { title: "Find a salon" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const minutes = (v: string | undefined, fallback: number) => {
  const n = Math.round(Number(v) / 15) * 15;
  return v && n >= 540 && n <= 1200 ? n : fallback;
};

export default async function Find({ searchParams }: PageProps<"/find">) {
  const q = await searchParams;
  const [names, places] = await Promise.all([serviceNames(), areas()]);
  const asked = one(q.service);
  const service = asked && names.includes(asked) ? asked : DEFAULT_SERVICE;
  const area = places.find((a) => a === one(q.area));
  const first = today(HOME_TZ);
  const last = addDays(first, 56);
  const day = one(q.date);
  const chosen = isDate(day) && day >= first && day <= last ? day : null;
  const found = chosen ? { date: chosen, found: await findSalons({ service, date: chosen, area }) } : await nextDayWithRoom(service);
  const list = area ? found.found.filter((f) => f.area === area) : found.found;
  const from = minutes(one(q.from), 780);
  const to = minutes(one(q.to), 1050);
  return (
    <main id="main" className="wrap-wide py-8 pb-16">
      <FindBoard
        key={`${service}|${found.date}|${area}`}
        found={list}
        services={names}
        areas={places}
        service={service}
        area={area ?? ""}
        date={found.date}
        first={first}
        last={last}
        initial={from + 30 <= to ? { from, to } : { from: 780, to: 1050 }}
      />
    </main>
  );
}
