import { currentUser } from "@/lib/auth";
import { visits } from "@/lib/people";

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");

/** A calendar file for one booking. */
export async function GET(_: Request, { params }: RouteContext<"/bookings/[ref]/calendar">) {
  const user = await currentUser();
  const [v] = user ? await visits(user.id, (await params).ref) : [];
  if (!v) return new Response("Not found", { status: 404 });
  const { booking: b, salon, stylist } = v;
  const text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SaloonBooking//EN", "BEGIN:VEVENT", `UID:${b.ref}@saloonbooking`, `DTSTAMP:${stamp(b.createdAt)}`, `DTSTART:${stamp(b.startsAt)}`, `DTEND:${stamp(b.endsAt)}`, `SUMMARY:${esc(`${b.title} at ${salon.name}`)}`, `LOCATION:${esc(`${salon.name}, ${salon.address}`)}`, `DESCRIPTION:${esc(`With ${stylist.name}. Reference ${b.ref}.`)}`, "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  return new Response(text, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="${b.ref}.ics"` } });
}
