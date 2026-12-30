import type { Metadata } from "next";
import { signOut } from "@/actions/auth";
import { Submit } from "@/components/submit";
import { button, Logo } from "@/components/ui";
import { isChallenge, requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in to the app", robots: { index: false } };

/** The phone app opens this to sign in with Google. It asks first, so nothing is handed over unseen. */
export default async function AppSignIn({ searchParams }: PageProps<"/app-sign-in">) {
  const { challenge } = await searchParams;
  if (!isChallenge(challenge)) return <main id="main" className="wrap max-w-[520px] py-16"><h1 className="text-4xl">Open this from the app</h1><p className="mt-3 text-lg text-muted">Go back to the SaloonBooking app and tap Continue with Google again.</p></main>;
  const user = await requireUser(`/app-sign-in?challenge=${challenge}`);
  return (
    <main id="main" className="wrap flex max-w-[520px] flex-col gap-6 py-10">
      <Logo />
      <h1 className="text-[clamp(34px,8vw,48px)]">Carry on in the app?</h1>
      <p className="text-lg text-muted">You’re signed in as {user.email}.</p>
      <form action="/app-sign-in/code" method="post" className="flex flex-col"><input type="hidden" name="challenge" value={challenge} /><button className={button("solid", "min-h-[50px]")}>Continue as {user.name.split(" ")[0] || user.email}</button></form>
      <form action={signOut}><input type="hidden" name="next" value={`/app-sign-in?challenge=${challenge}`} /><Submit kind="ghost">Use another account</Submit></form>
    </main>
  );
}
