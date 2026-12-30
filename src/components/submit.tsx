"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./ui";

const Busy = createContext(false);

/** A form button that locks while its form is on the way, so nothing is sent twice. */
export function Submit({ busy = "One moment…", confirm, children, ...rest }: ComponentProps<typeof Button> & { busy?: string; confirm?: string }) {
  const { pending: plain } = useFormStatus();
  const pending = useContext(Busy) || plain;
  return (
    <Button {...rest} type="submit" disabled={pending || rest.disabled} onClick={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {pending ? busy : children}
    </Button>
  );
}

export const FormError = ({ children }: { children?: string }) => (children ? <p role="alert" className="rounded-lg bg-warn px-4 py-3 text-[15px] font-medium text-warnink">{children}</p> : null);

type State = { error?: string; ok?: string };
type Action = (state: State, form: FormData) => Promise<State>;

/** Sends a form to a server action, keeps what was typed when something is wrong, and says how it went. */
export function ActionForm({ action, children, className = "flex flex-col gap-4", clear = false, quiet = false, label }: { action: Action; children: ReactNode; className?: string; clear?: boolean; quiet?: boolean; label?: string }) {
  const [state, send, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clear && state.ok) form.current?.reset();
  }, [clear, state]);
  return (
    <form
      ref={form}
      action={send}
      aria-label={label}
      className={className}
      onSubmit={(e) => {
        // Handled here because a plain form action empties the fields even when the answer is an error.
        e.preventDefault();
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => send(data));
      }}
    >
      <Busy value={pending}>
        {children}
        <FormError>{state.error}</FormError>
        {state.ok && !pending && <p role="status" className={quiet ? "sr-only" : "basis-full text-[15px] font-semibold text-deep"}>{state.ok}</p>}
      </Busy>
    </form>
  );
}
