import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { demoSignIn } from "@/actions/auth";
import { SignInForm } from "@/components/sign-in-form";
import { FormError, Submit } from "@/components/submit";
import { button, Logo, Photo } from "@/components/ui";
import { currentUser, safeNext } from "@/lib/auth";
import { googleOn, isDemo } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };
const DEMO = [["maya@example.com", "A customer", "Maya"], ["ama@example.com", "A salon owner", "Ama"], ["leo@example.com", "A stylist", "Leo"], ["admin@example.com", "The platform admin", "Rana"]];

export default async function SignIn({ searchParams }: PageProps<"/sign-in">) {
  const q = await searchParams;
  const next = safeNext(q.next, "");
  if (await currentUser()) redirect(next || "/find");
  return (
    <main id="main" className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-6 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-5 py-10">
          <h1 className="text-[clamp(40px,5vw,52px)]">Come on in</h1>
          <p className="text-lg text-muted">Sign in or create an account. We’ll send a code, so there’s no password to remember.</p>
          {q.problem === "google" && <FormError>Google sign-in didn’t finish. Try again, or use a code by email.</FormError>}
          {googleOn() && (
            <>
              <a href={`/auth/google${next && `?next=${encodeURIComponent(next)}`}`} className={button("line", "min-h-[50px]")}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#4285F4" d="M46.500 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.600c-.5 2.900-2.200 5.400-4.700 7v5.900h7.600c4.500-4.100 7-10.200 7-17.400z" /><path fill="#34A853" d="M24 47c6.300 0 11.600-2.100 15.500-5.600l-7.600-5.900c-2.100 1.400-4.800 2.300-7.900 2.300-6.100 0-11.300-4.100-13.100-9.700H3v6.100C6.900 41.900 14.800 47 24 47z" /><path fill="#FBBC05" d="M10.900 28.100c-.5-1.400-.7-2.800-.7-4.100s.3-2.800.7-4.100v-6.100H3C1.400 16.900.5 20.300.5 24s.9 7.100 2.500 10.200z" /><path fill="#EA4335" d="M24 10.200c3.400 0 6.500 1.200 8.900 3.500l6.700-6.700C35.600 3.200 30.300 1 24 1 14.800 1 6.900 6.100 3 13.800l7.900 6.100c1.800-5.600 7-9.700 13.100-9.700z" /></svg>
                Continue with Google
              </a>
              <p className="flex items-center gap-3 text-[15px] text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</p>
            </>
          )}
          <SignInForm next={next} />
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
