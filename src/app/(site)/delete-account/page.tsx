import type { Metadata } from "next";
import { DeleteForm } from "@/components/delete-form";
import { LinkButton } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { firebaseConfig, firebaseEmulator } from "@/lib/env";

export const metadata: Metadata = { title: "Delete your account" };

/** Open to everyone, because Google Play asks for a web address that explains this. */
export default async function DeleteAccount({ searchParams }: PageProps<"/delete-account">) {
  const [{ done }, user] = await Promise.all([searchParams, currentUser()]);
  const config = firebaseConfig();
  if (done && !user)
    return (
      <main id="main" className="wrap flex max-w-[640px] flex-col items-start gap-6 py-12 pb-20">
        <h1 className="text-[clamp(34px,4.4vw,48px)]">Your account is deleted</h1>
        <p className="text-lg text-muted">Thanks for spending time with us. You can make a new account whenever you like.</p>
        <LinkButton kind="line" href="/">Home</LinkButton>
      </main>
    );
  return (
    <main id="main" className="wrap flex max-w-[640px] flex-col gap-6 py-12 pb-20">
      <h1 className="text-[clamp(34px,4.4vw,48px)]">Delete your SaloonBooking account</h1>
      <p>Your profile, hair notes, photos, reviews, saved things and conversations go straight away. We can’t bring them back.</p>
      <p className="text-muted">Salons keep the date, service and price of past visits, without your name. We keep payment records the law asks for. If you have a visit coming up, cancel it first.</p>
      {user && config ? <DeleteForm email={user.email} config={config} emulator={firebaseEmulator()} /> : <LinkButton className="self-start" href="/sign-in?next=/delete-account">Sign in to delete it</LinkButton>}
    </main>
  );
}
