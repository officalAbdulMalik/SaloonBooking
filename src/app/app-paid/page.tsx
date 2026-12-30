import type { Metadata } from "next";
import { Logo } from "@/components/ui";

export const metadata: Metadata = { title: "Back to the app", robots: { index: false } };

/** Where Stripe leaves people who are paying from the phone app. The app asks Stripe itself how it went. */
export default async function AppPaid({ searchParams }: PageProps<"/app-paid">) {
  const paid = typeof (await searchParams).paid === "string";
  return (
    <main id="main" className="wrap flex max-w-[520px] flex-col gap-6 py-10">
      <Logo />
      <h1 className="text-[clamp(34px,8vw,48px)]">{paid ? "Thanks, that’s everything" : "Nothing was taken"}</h1>
      <p className="text-lg text-muted">Close this page to go back to the SaloonBooking app. {paid ? "Your booking is waiting there." : "Your time is still held for a few minutes if you’d like to try again."}</p>
    </main>
  );
}
