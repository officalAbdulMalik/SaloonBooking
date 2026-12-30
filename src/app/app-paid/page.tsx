import type { Metadata } from "next";
import { Logo } from "@/components/ui";

export const metadata: Metadata = { title: "Back to the app", robots: { index: false } };

/** Where Stripe leaves people who came from the phone app, after paying or after setting up a salon's payouts. The app asks Stripe itself how it went. */
export default async function AppPaid({ searchParams }: PageProps<"/app-paid">) {
  const q = await searchParams;
  const [title, more] = q.stripe ? ["Back to the app", "It checks with Stripe whether your salon can be paid yet."] : typeof q.paid === "string" ? ["Thanks, that’s everything", "It shows your payment in a few seconds."] : ["Nothing was taken", "You can try again from there."];
  return (
    <main id="main" className="wrap flex max-w-[520px] flex-col gap-6 py-10">
      <Logo />
      <h1 className="text-[clamp(34px,8vw,48px)]">{title}</h1>
      <p className="text-lg text-muted">Close this page to go back to the SaloonBooking app. {more}</p>
    </main>
  );
}
