import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { demoSignIn } from "@/actions/auth";
import { SignInForm } from "@/components/sign-in-form";
import { FormError, Submit } from "@/components/submit";
import { Logo, Photo } from "@/components/ui";
import { currentUser, safeNext } from "@/lib/auth";
import { firebaseConfig, firebaseEmulator, isDemo, siteUrl } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };
const DEMO = [["maya@example.com", "A customer", "Maya"], ["ama@example.com", "A salon owner", "Ama"], ["leo@example.com", "A stylist", "Leo"], ["admin@example.com", "The platform admin", "Rana"]];

export default async function SignIn({ searchParams }: PageProps<"/sign-in">) {
  const q = await searchParams;
  const next = safeNext(q.next, "");
  if (await currentUser()) redirect(next || "/find");
  const config = firebaseConfig();
  return (
    <main id="main" className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-6 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-5 py-10">
          <h1 className="text-[clamp(40px,5vw,52px)]">Come on in</h1>
          <p className="text-lg text-muted">Sign in or create an account to book, move and keep track of visits.</p>
          {config ? <SignInForm next={next} config={config} emulator={firebaseEmulator()} site={siteUrl()} /> : <FormError>Sign-in isn’t set up on this site yet.</FormError>}
          <p className="text-sm text-muted">By signing in you agree to our <Link href="/terms" className="underline underline-offset-2">terms</Link> and <Link href="/privacy" className="underline underline-offset-2">privacy policy</Link>.</p>
          {isDemo() && (
            <section className="mt-3 flex flex-col gap-3 rounded-xl border border-dashed border-dash bg-sand p-5">
              <h2 className="text-lg">Look around with sample data</h2>
              <div className="flex flex-wrap gap-2">
                {DEMO.map(([email, who, name]) => <form key={email} action={demoSignIn}><input type="hidden" name="email" value={email} /><input type="hidden" name="next" value={next} /><Submit kind="line">{name}, {who.charAt(0).toLowerCase() + who.slice(1)}</Submit></form>)}
              </div>
            </section>
          )}
        </div>
      </div>
      <div className="relative hidden lg:block"><Photo src="/photos/signin.jpg" sizes="50vw" priority /></div>
    </main>
  );
}
