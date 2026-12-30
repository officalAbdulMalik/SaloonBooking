import type { Metadata } from "next";
import { contact } from "@/actions/customer";
import { Icon } from "@/components/icon";
import { Footer } from "@/components/site";
import { ActionForm, Submit } from "@/components/submit";
import { Label } from "@/components/ui";
import { getDb } from "@/db";
import { platformSettings } from "@/db/schema";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Help and contact" };
const Q = [
  ["I need to move or cancel", "Open My bookings, choose the visit and take another open piece. If you’re past the salon’s cut-off, call them directly. The number is on the booking."],
  ["I’m not sure my booking went through", "Check My bookings. If the visit says Confirmed, the chair is yours."],
  ["When do I pay?", "At the salon, on the day. Some salons ask for a deposit on longer visits. You see it before you book, it comes off your total, and you get it back if you cancel in time."],
  ["How does the waitlist work?", "Tell us the hours you could make. When a gap opens we email you, and it shows in My bookings with a button to take it, and nobody else can book it while you decide."],
  ["Change my name or number", "Go to your profile and edit your details. Salons you’ve booked see the new ones the next time you book."],
];

export default async function Help() {
  const db = await getDb();
  const [[settings], user] = await Promise.all([db.select().from(platformSettings), currentUser()]);
  return (
    <main id="main">
      <div className="wrap flex flex-col gap-12 py-12 sm:py-16">
        <h1 className="text-[clamp(40px,5vw,64px)]">What’s going on?</h1>
        <div className="grid items-start gap-12 lg:grid-cols-[3fr_2fr]">
          <section><h2 className="mb-4 text-[30px]">Asked most</h2>{Q.map(([q, a], i) => <details key={q} open={!i} className="border-t border-line py-1.5"><summary className="py-3.5 text-[19px] font-semibold">{q}</summary><p className="max-w-[600px] pb-4 text-[17px] text-muted">{a}</p></details>)}</section>
          <section className="card flex flex-col gap-5 p-6 sm:p-7">
            <h2 className="text-[30px]">Write to us</h2>
            <ActionForm action={contact} label="Write to us" clear>
              <Label label="Your name"><input name="name" className="field" defaultValue={user?.name} autoComplete="name" required minLength={2} maxLength={80} /></Label>
              <Label label="Email"><input name="email" type="email" className="field" defaultValue={user?.email} autoComplete="email" required maxLength={200} /></Label>
              <Label label="Booking reference, if you have one"><input name="bookingRef" className="field" placeholder="SB-" maxLength={20} /></Label>
              <Label label="What happened?"><textarea name="body" rows={5} className="field h-auto py-3" required minLength={5} maxLength={3000} /></Label>
              <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
              <Submit className="min-h-[50px]">Send message</Submit>
            </ActionForm>
            {settings?.supportEmail && <a href={`mailto:${settings.supportEmail}`} className="inline-flex items-center gap-2 text-muted"><Icon name="mail" />{settings.supportEmail}</a>}
          </section>
        </div>
      </div>
      <Footer />
    </main>
  );
}
