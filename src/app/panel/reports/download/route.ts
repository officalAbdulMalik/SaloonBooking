import { requireSalon } from "@/lib/auth";
import { csv } from "@/lib/csv";
import { finished, monday, nowIn } from "@/lib/panel";
import { addDays, clock, toLocal } from "@/lib/time";

export async function GET() {
  const { salon } = await requireSalon();
  const rows = await finished(salon, addDays(monday(nowIn(salon).date), -49));
  return csv(`${salon.slug}-visits`, [
    ["Date", "Start", "Reference", "Services", "Stylist", "Total", "Booked through"],
    ...rows.map(({ booking: b, stylist }) => {
      const at = toLocal(b.startsAt, salon.timezone);
      return [at.date, clock(at.min), b.ref, b.title, stylist, (b.totalCents / 100).toFixed(2), b.source];
    }),
  ]);
}
