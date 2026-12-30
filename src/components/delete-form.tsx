"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup, type Auth, type UserCredential } from "firebase/auth";
import { deleteAccount } from "@/actions/auth";
import type { FirebaseConfig } from "@/lib/env";
import { connect, wordsFor } from "./sign-in-form";
import { FormError } from "./submit";
import { Button, Label } from "./ui";

/** Asks them to sign in once more, then deletes everything. */
export function DeleteForm({ email, config, emulator }: { email: string; config: FirebaseConfig; emulator: string | null }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const auth = useRef<Auth>(null);
  useEffect(() => { auth.current = connect(config, emulator); }, [config, emulator]);

  const go = async (signIn: Promise<UserCredential>) => {
    setBusy(true);
    setError("");
    try {
      const out = await deleteAccount(await (await signIn).user.getIdToken());
      if (out?.error) setError(out.error);
    } catch (e) {
      if (!(e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) setError(wordsFor(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void go(signInWithEmailAndPassword(auth.current!, email, String(new FormData(e.currentTarget).get("password"))));
  };
  return (
    <form onSubmit={submit} className="card flex flex-col gap-4 p-6" aria-label="Delete your account">
      <p>To be sure it’s you, sign in once more as <strong className="break-words">{email}</strong>.</p>
      <Label label="Your password"><input name="password" type="password" className="field" autoComplete="current-password" required maxLength={200} /></Label>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{busy ? "One moment…" : "Delete it for good"}</Button>
        <Button type="button" kind="line" disabled={busy} onClick={() => go(signInWithPopup(auth.current!, new GoogleAuthProvider().setCustomParameters({ login_hint: email })))}>I use Google. Check and delete</Button>
      </div>
    </form>
  );
}
