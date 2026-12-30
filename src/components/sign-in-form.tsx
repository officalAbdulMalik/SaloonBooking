"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { getApps, initializeApp } from "firebase/app";
import {
  browserPopupRedirectResolver, connectAuthEmulator, createUserWithEmailAndPassword, getAuth, GoogleAuthProvider, initializeAuth, inMemoryPersistence,
  sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, type Auth, type User,
} from "firebase/auth";
import { enter } from "@/actions/auth";
import type { FirebaseConfig } from "@/lib/env";
import { FormError } from "./submit";
import { Button, Label } from "./ui";

type Mode = "in" | "new" | "reset" | "verify";
const WORDS: Record<string, string> = {
  "auth/invalid-credential": "That email and password don’t match. Try again, or reset your password.",
  "auth/user-not-found": "That email and password don’t match. Try again, or reset your password.",
  "auth/wrong-password": "That email and password don’t match. Try again, or reset your password.",
  "auth/email-already-in-use": "There’s already an account with that email. Sign in, or reset your password.",
  "auth/invalid-email": "Check the email address.",
  "auth/weak-password": "Pick a longer password, at least 8 characters.",
  "auth/password-does-not-meet-requirements": "Pick a stronger password, with letters and numbers.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
  "auth/user-disabled": "This account has been closed. Write to us from the help page.",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site, then try again.",
  "auth/network-request-failed": "We couldn’t reach the sign-in service. Check your connection.",
};
const QUIET = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"];
const codeOf = (e: unknown) => (e as { code?: string })?.code ?? "";

/** Firebase proves who someone is, then forgets them. Staying signed in is this site's own cookie. */
export function connect(config: FirebaseConfig, emulator: string | null): Auth {
  const known = getApps()[0];
  if (known) return getAuth(known);
  const auth = initializeAuth(initializeApp(config), { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver });
  if (emulator) connectAuthEmulator(auth, `http://${emulator}`, { disableWarnings: true });
  return auth;
}

/** What to tell someone when Firebase says no. Nothing when they closed the window themselves. */
export function wordsFor(e: unknown) {
  const code = codeOf(e);
  if (QUIET.includes(code)) return "";
  if (!WORDS[code]) console.error("Sign-in failed", code || e);
  return WORDS[code] ?? "That didn’t work. Try again in a minute.";
}

export function SignInForm({ next, config, emulator, site }: { next: string; config: FirebaseConfig; emulator: string | null; site: string }) {
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const auth = useRef<Auth>(null);
  const waiting = useRef<User>(null);
  // Ready before the first tap: some browsers only allow a pop-up straight after one.
  useEffect(() => { auth.current = connect(config, emulator); }, [config, emulator]);

  const show = (m: Mode) => { setMode(m); setError(""); setNote(""); };
  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      await job();
    } catch (e) {
      if ((e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) return; // signed in, and on the way
      setError(wordsFor(e));
    } finally {
      setBusy(false);
    }
  };

  const mailLink = async (user: User) => {
    const back = { url: `${site}/sign-in${next && `?next=${encodeURIComponent(next)}`}` };
    // Without the way back the email still works, so a site address Firebase doesn't know yet mustn't stop it.
    await sendEmailVerification(user, back).catch((e) => { if (/continue-uri|continue-url/.test(codeOf(e))) return sendEmailVerification(user); throw e; });
  };
  const finish = async (user: User) => {
    const out = await enter(await user.getIdToken(true), next);
    if (out?.error) setError(out.error);
    return out;
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    const to = email.trim();
    void run(async () => {
      if (mode === "reset") {
        await sendPasswordResetEmail(auth.current!, to).catch((x) => { if (codeOf(x) !== "auth/user-not-found") throw x; });
        setMode("in");
        setNote(`If there’s an account for ${to}, a link to set a new password is on its way.`);
        return;
      }
      if (mode === "new") {
        const { user } = await createUserWithEmailAndPassword(auth.current!, to, password);
        waiting.current = user;
        setMode("verify");
        await mailLink(user);
        return;
      }
      const { user } = await signInWithEmailAndPassword(auth.current!, to, password);
      if (user.emailVerified) return void (await finish(user));
      waiting.current = user;
      setMode("verify");
      await mailLink(user);
    });
  };
  const google = () => {
    // No waiting before this call, or the browser treats the window as unasked for.
    const opened = signInWithPopup(auth.current!, new GoogleAuthProvider().setCustomParameters({ prompt: "select_account" }));
    void run(async () => void (await finish((await opened).user)));
  };
  const check = (quiet = false) => run(async () => {
    const user = waiting.current!;
    await user.reload();
    if (user.emailVerified) await finish(user);
    else if (!quiet) setError("Not confirmed yet. Open the link in the email first.");
  });
  // Coming back from the inbox is usually enough to carry on.
  const back = useEffectEvent(() => { if (mode === "verify" && document.visibilityState === "visible") void check(true); });
  useEffect(() => {
    const seen = () => back();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, []);

  if (mode === "verify")
    return (
      <div className="flex flex-col gap-4">
        <p role="status">We sent a link to <strong>{email.trim()}</strong>. Open it to confirm the address is yours, then come back here. If it isn’t in your inbox, look in spam.</p>
        <FormError>{error}</FormError>
        {note && <p role="status" className="text-[15px] font-semibold text-deep">{note}</p>}
        <Button type="button" disabled={busy} onClick={() => check()} className="min-h-[50px]">{busy ? "Checking…" : "I’ve opened the link"}</Button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" kind="ghost" disabled={busy} onClick={() => run(async () => { await mailLink(waiting.current!); setNote("Sent again."); })}>Send it again</Button>
          <Button type="button" kind="ghost" disabled={busy} onClick={() => { waiting.current = null; show("in"); }}>Use another email</Button>
        </div>
      </div>
    );

  return (
    <div className="flex flex-col gap-5">
      {mode !== "reset" && (
        <>
          <Button type="button" kind="line" disabled={busy} onClick={google} className="min-h-[50px]">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#4285F4" d="M46.500 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.600c-.5 2.900-2.200 5.400-4.700 7v5.900h7.600c4.500-4.100 7-10.200 7-17.400z" /><path fill="#34A853" d="M24 47c6.300 0 11.600-2.100 15.500-5.600l-7.600-5.900c-2.100 1.400-4.800 2.300-7.900 2.300-6.100 0-11.300-4.100-13.100-9.700H3v6.100C6.900 41.900 14.800 47 24 47z" /><path fill="#FBBC05" d="M10.900 28.100c-.5-1.400-.7-2.800-.7-4.100s.3-2.800.7-4.100v-6.100H3C1.400 16.900.5 20.300.5 24s.9 7.100 2.500 10.200z" /><path fill="#EA4335" d="M24 10.200c3.400 0 6.500 1.200 8.900 3.500l6.700-6.700C35.600 3.200 30.300 1 24 1 14.800 1 6.900 6.100 3 13.800l7.900 6.100c1.800-5.600 7-9.700 13.100-9.700z" /></svg>
            Continue with Google
          </Button>
          <p className="flex items-center gap-3 text-[15px] text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</p>
        </>
      )}
      <form onSubmit={submit} className="flex flex-col gap-4" aria-label={mode === "new" ? "Create an account" : mode === "reset" ? "Reset your password" : "Sign in"}>
        {mode === "reset" && <p>Tell us your email and we’ll send a link to set a new password.</p>}
        <Label label="Email"><input name="email" type="email" className="field" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} /></Label>
        {mode !== "reset" && <Label label="Password" hint={mode === "new" ? "At least 8 characters" : undefined}><input key={mode} name="password" type="password" className="field" autoComplete={mode === "new" ? "new-password" : "current-password"} required minLength={mode === "new" ? 8 : undefined} maxLength={200} /></Label>}
        <FormError>{error}</FormError>
        {note && <p role="status" className="rounded-lg bg-quiet px-4 py-3 text-[15px]">{note}</p>}
        <Button type="submit" disabled={busy} className="min-h-[50px]">{busy ? "One moment…" : mode === "new" ? "Create account" : mode === "reset" ? "Send the link" : "Sign in"}</Button>
      </form>
      <div className="flex flex-wrap justify-between gap-2">
        {mode === "in" && <Button type="button" kind="ghost" className="!px-0" onClick={() => show("new")}>New here? Create an account</Button>}
        {mode === "in" && <Button type="button" kind="ghost" className="!px-0" onClick={() => show("reset")}>Forgot password?</Button>}
        {mode !== "in" && <Button type="button" kind="ghost" className="!px-0" onClick={() => show("in")}>{mode === "new" ? "Have an account? Sign in" : "Back to sign in"}</Button>}
      </div>
    </div>
  );
}
