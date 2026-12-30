"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "./ui";

const still = () => () => {};
export function CopyLink({ path, label }: { path: string; label: string }) {
  const origin = useSyncExternalStore(still, () => window.location.origin, () => "");
  const [done, setDone] = useState(false);
  return (
    <div className="flex gap-2">
      <input readOnly aria-label={label} value={origin + path} className="field" onFocus={(e) => e.target.select()} />
      <Button kind="line" className="min-h-12" onClick={async () => { await navigator.clipboard.writeText(origin + path); setDone(true); setTimeout(() => setDone(false), 2000); }}>{done ? "Copied" : "Copy"}</Button>
    </div>
  );
}
