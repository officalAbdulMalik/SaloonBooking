import type { Metadata } from "next";
import Link from "next/link";
import { Legal, legalNames } from "@/components/legal";

export const metadata: Metadata = { title: "Privacy" };

export default async function Privacy() {
  const { company, address, ready } = await legalNames();
  return (
    <Legal title="Privacy" updated="30 December 2026" ready={ready} sections={[
      ["The short version", ["We collect what a salon needs to look after you and what we need to run the site. We don’t sell it, and there are no advertising trackers.", `${company}, ${address}, is responsible for your information on SaloonBooking. A salon is responsible for the notes it keeps about its own clients.`]],
      ["What we keep", [
        "Your account: email, name, phone number, area and photo, if you add them.",
        "Your visits: what you booked, when, where, the price, any note you left, and whether you came.",
        "Hair notes: things like allergies and past colour. These can say something about your health, so they are always optional. Clear them from your profile whenever you like.",
        "What you write: reviews, messages to salons, and messages to us, with any photos you add to them.",
      ]],
      ["Who sees it", [
        "A salon you book with sees your name, contact details, photo, hair notes and your visits with them. Your allergies are shown beside your appointment so nobody is hurt.",
        "Your review appears on the salon’s page with your first name, and with the photo if you add one.",
        "Companies that do a job for us: our hosting provider, Google Firebase for signing in, Resend for emails and Stripe for card payments. Stripe handles your card. We never see the number.",
        "Our own team can see account and booking details when they need to help you or deal with a report.",
      ]],
      ["Why we’re allowed to", ["Mostly because we can’t provide your booking without it. We use hair notes only because you chose to add them. We keep some records because the law asks us to, and we use some information to stop misuse."]],
      ["Emails", ["You always get emails about your own bookings. Reminders, waitlist openings and trim nudges can be switched off in your profile."]],
      ["Cookies", ["We use one cookie to keep you signed in for up to 60 days. The site needs it to work."]],
      ["How long we keep it", ["As long as you have an account. When you delete it, your profile, photos, reviews, saved things and conversations go at once. A salon keeps the date, service and price of past visits without your name, and we keep payment records the law asks for. Copies in backups and emails already sent to a salon can last a little longer."]],
      ["Your choices", [<>You can change most details in <Link key="y" href="/you" className="underline underline-offset-4">your profile</Link>. You can <Link key="d" href="/delete-account" className="underline underline-offset-4">delete your account</Link> yourself. To get a copy of your information or correct something you can’t reach, write to us from the <Link key="h" href="/help" className="underline underline-offset-4">help page</Link>. You can also complain to the data protection authority where you live.</>]],
    ]} />
  );
}
