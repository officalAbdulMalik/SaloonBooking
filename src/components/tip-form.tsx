"use client";

import { useState } from "react";
import { leaveTip } from "@/actions/customer";
import { ActionForm, Submit } from "./submit";

const pill = "inline-flex min-h-11 min-w-[72px] items-center justify-center rounded-lg border border-edge px-4 text-[15px] font-semibold has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-open";

/** Nothing, $3, $5, or an amount of their own. */
export function TipField({ who, none = true, onPick }: { who: string; none?: boolean; onPick?: (dollars: string) => void }) {
  const [tip, setTip] = useState(none ? "0" : "5");
  const pick = (v: string) => { setTip(v); onPick?.(v === "other" ? "" : v); };
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">Tip {who}</legend>
      <div className="flex flex-wrap gap-2">
        {[...(none ? [["0", "None"]] : []), ["3", "$3"], ["5", "$5"], ["other", "Other"]].map(([v, t]) => (
          <label key={v} className={pill}><input type="radio" name="tip" value={v} checked={tip === v} onChange={() => pick(v)} className="sr-only" />{t}</label>
        ))}
        {tip === "other" && <label className="flex items-center gap-2 font-semibold">$<input name="tipOther" type="number" inputMode="decimal" min={1} max={200} step="0.01" required aria-label="Tip in dollars" className="field h-11 w-28" onChange={(e) => onPick?.(e.target.value)} /></label>}
      </div>
      <p className="mt-2 text-sm text-muted">Paid by card on Stripe’s page. It goes to the salon, marked for {who}.</p>
    </fieldset>
  );
}

export const TipForm = ({ refCode, who }: { refCode: string; who: string }) => (
  <ActionForm action={leaveTip} label={`Tip ${who}`}>
    <input type="hidden" name="ref" value={refCode} />
    <TipField who={who} none={false} />
    <Submit kind="line" className="self-start" busy="Opening Stripe…">Leave a tip</Submit>
  </ActionForm>
);
