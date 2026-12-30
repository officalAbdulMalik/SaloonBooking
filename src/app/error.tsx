"use client";

import { Button, Logo } from "@/components/ui";

export default function Problem({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="wrap flex min-h-dvh flex-col py-6">
      <Logo />
      <div className="flex flex-1 flex-col items-start justify-center gap-5"><h1 className="text-[clamp(36px,5vw,60px)]">That didn’t load.</h1><p className="text-lg text-muted">Nothing was booked or changed. Try once more.</p><Button onClick={reset}>Try again</Button></div>
    </main>
  );
}
