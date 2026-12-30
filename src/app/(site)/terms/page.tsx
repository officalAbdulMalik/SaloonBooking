import type { Metadata } from "next";
import Link from "next/link";
import { Legal, legalNames } from "@/components/legal";

export const metadata: Metadata = { title: "Terms" };
const help = <Link key="h" href="/help" className="underline underline-offset-4">help page</Link>;

export default async function Terms() {
  const { company, address, ready } = await legalNames();
  return (
    <Legal title="Terms" updated="30 December 2026" ready={ready} sections={[
      ["Who we are", [`SaloonBooking is run by ${company}, ${address}. We help people find and book salons. The salon, not SaloonBooking, provides your appointment, and your agreement for that appointment is with the salon.`]],
      ["Your account", ["You sign in with your email and a password, or with Google. Keep both your password and your email account safe, because whoever has them can sign in as you.", "Give salons your real name and a number that works. You need to be at least 16 to have an account."]],
      ["Booking a visit", ["When a booking says Confirmed, the salon is holding that time for you. When it says Waiting for the salon, they still have to accept it.", "Prices and times come from the salon. If your hair or skin needs something different on the day, the salon should agree any change in price with you first."]],
      ["Paying and deposits", ["You pay the salon directly, on the day. Some salons ask for a deposit when you book. You see the amount before you pay, and it comes off your total. Where a salon asks for a deposit you can also choose to pay the whole price then.", "Card payments are handled by Stripe and paid to the salon. A tip you leave by card also goes to the salon, marked for the person you tipped."]],
      ["Moving and cancelling", ["You can move or cancel for free until the cut-off shown on your booking. Do that and anything you paid goes back to your card.", "If you cancel after the cut-off or don’t come, the salon may keep the deposit, and anything you paid on top of it goes back. If the salon cancels, you get everything back. None of this takes away rights you have by law."]],
      ["Reviews, messages and photos", ["Be honest and be kind. Don’t post anything untrue, abusive or private about someone else, and only upload photos you have the right to use.", "You keep ownership of what you post, and you let us show it on SaloonBooking. We can remove anything that breaks these terms."]],
      ["If you run a salon", ["Keep your services, prices and hours correct, honour the bookings you confirm, and hold whatever licences and insurance your work needs.", "Use customers’ details only for their visits with you. Fees are agreed with you when you join."]],
      ["Pausing accounts", ["We can pause an account that misuses SaloonBooking, for example with repeated missed visits, abuse or fake bookings. Write to us if you think we got it wrong."]],
      ["What we’re responsible for", ["We work to keep SaloonBooking running and correct, but it can’t always be available. We aren’t responsible for the work a salon does. We don’t limit our responsibility where the law doesn’t allow it."]],
      ["Changes and questions", ["If we change these terms in a way that matters to you, we’ll tell you before it takes effect.", <>Questions? Write to us from the {help}.</>]],
    ]} />
  );
}
