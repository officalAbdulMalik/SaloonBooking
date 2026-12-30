"use client";

import { setVisit } from "@/actions/panel";
import type { BookingStatus } from "@/db/schema";
import { ActionForm, Submit } from "./submit";

/** Only the steps that make sense for where this visit is now. */
export function VisitActions({ refCode, status, started, compact = false }: { refCode: string; status: BookingStatus; started: boolean; compact?: boolean }) {
  const open = status === "pending" || status === "confirmed";
  return (
    <ActionForm action={setVisit} label="Update this visit" className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="ref" value={refCode} />
      {status === "pending" && <Submit name="to" value="confirmed">Confirm</Submit>}
      {status === "confirmed" && <Submit name="to" value="arrived" kind={compact ? "line" : "solid"}>Check in</Submit>}
      {status === "arrived" && <Submit name="to" value="done" kind={compact ? "line" : "solid"}>Finish visit</Submit>}
      {!compact && started && status !== "no_show" && status !== "pending" && <Submit name="to" value="no_show" kind="ghost" confirm="Mark this as a no-show?">Mark no-show</Submit>}
      {!compact && open && !started && <Submit name="to" value="cancelled" kind="ghost" confirm="Cancel this booking? The time opens up again.">Cancel booking</Submit>}
    </ActionForm>
  );
}
