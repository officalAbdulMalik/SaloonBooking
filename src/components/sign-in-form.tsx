"use client";

import { startTransition, useActionState } from "react";
import { signIn } from "@/actions/auth";
import { FormError } from "./submit";
import { Button, Label } from "./ui";

export function SignInForm({ next }: { next: string }) {
  const [state, send, pending] = useActionState(signIn, { step: "email" });
  const code = state.step === "code";
  return (
    <form
      action={send}
      className="flex flex-col gap-4"
      onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => send(data)); }}
    >
      <input type="hidden" name="next" value={next} />
      {code ? (
        <>
          <input type="hidden" name="email" value={state.email} />
          <p role="status">We sent a 6 digit code to <strong>{state.email}</strong>. It works for 10 minutes.</p>
          {state.shown && <p className="rounded-lg bg-sand px-4 py-3 text-[15px]">Demo mode, no email was sent. Your code is <strong className="tabular-nums" data-testid="demo-code">{state.shown}</strong>.</p>}
          <Label label="Your code"><input key="code" name="code" className="field text-xl tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" maxLength={8} autoFocus required /></Label>
          <FormError>{state.error}</FormError>
          <Button type="submit" name="intent" value="verify" disabled={pending} className="min-h-[50px]">{pending ? "Checking…" : "Sign in"}</Button>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" formNoValidate name="intent" value="send" kind="ghost" disabled={pending}>Send a new code</Button>
            <Button type="submit" formNoValidate name="intent" value="restart" kind="ghost" disabled={pending}>Use another email</Button>
          </div>
        </>
      ) : (
        <>
          <Label label="Email"><input key="email" name="email" type="email" className="field" autoComplete="email" defaultValue={state.email} required maxLength={200} /></Label>
          <FormError>{state.error}</FormError>
          <Button type="submit" name="intent" value="send" disabled={pending} className="min-h-[50px]">{pending ? "Sending…" : "Send my code"}</Button>
        </>
      )}
    </form>
  );
}
