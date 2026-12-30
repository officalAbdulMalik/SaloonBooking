"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Runs a server check now and every few seconds, and redraws the page after each one. */
export function ActionRefresh({ action, every = 4000 }: { action: () => Promise<unknown>; every?: number }) {
  const router = useRouter();
  useEffect(() => {
    let on = true;
    let t: ReturnType<typeof setTimeout>;
    const go = async () => {
      await action().catch(() => {});
      if (!on) return;
      router.refresh();
      t = setTimeout(go, every);
    };
    go();
    return () => { on = false; clearTimeout(t); };
  // The check itself doesn't change while the page is open.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
