"use client";

import { useOptimistic, useTransition } from "react";
import { toggleSaved } from "@/actions/customer";
import { Button } from "./ui";
import { Icon } from "./icon";

export function SaveButton({ kind, id, saved }: { kind: "salon" | "look"; id: string; saved: boolean }) {
  const [on, setOn] = useOptimistic(saved);
  const [, start] = useTransition();
  return (
    <Button kind="line" aria-pressed={on} onClick={() => start(async () => { setOn(!on); await toggleSaved(kind, id); })}>
      <Icon name="heart" size={18} fill={on} className={on ? "text-open" : ""} />
      {on ? "Saved" : "Save"}
    </Button>
  );
}
