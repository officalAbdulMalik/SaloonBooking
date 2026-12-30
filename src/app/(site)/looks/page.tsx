import type { Metadata } from "next";
import Link from "next/link";
import { LookCard } from "@/components/look-card";
import { Footer } from "@/components/site";
import { button, LinkButton } from "@/components/ui";
import { LOOK_GROUPS, LOOKS } from "@/lib/looks";

export const metadata: Metadata = { title: "Looks" };

export default async function Looks({ searchParams }: PageProps<"/looks">) {
  const { group } = await searchParams;
  const now = LOOK_GROUPS.find((g) => g === group);
  return (
    <main id="main">
      <div className="wrap flex flex-col gap-6 py-10 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <h1 className="max-w-[600px] text-[clamp(38px,5vw,64px)]">Point at the hair you want.</h1>
          <p className="max-w-[340px] text-[17px] text-muted">Each look shows how long it takes and what it starts at. Choose one to see who has room for it.</p>
        </div>
        <nav aria-label="Kinds of look" className="noscroll -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          {["All", ...LOOK_GROUPS].map((g) => (
            <Link key={g} href={g === "All" ? "/looks" : `/looks?group=${encodeURIComponent(g)}`} aria-current={(now ?? "All") === g ? "true" : undefined} className={button((now ?? "All") === g ? "solid" : "line", "flex-none px-4")}>{g}</Link>
          ))}
        </nav>
        <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3">{LOOKS.filter((l) => !now || l.group === now).map((l) => <LookCard key={l.key} look={l} price />)}</div>
      </div>
      <section className="bg-ground">
        <div className="wrap flex flex-wrap items-center justify-between gap-6 py-16">
          <div>
            <h2 className="text-[clamp(28px,3.4vw,42px)]">Got a picture on your phone?</h2>
            <p className="mt-2 max-w-[520px] text-muted">Describe it in the note when you book, and show your stylist when you sit down.</p>
          </div>
          <LinkButton href="/find">Start a booking</LinkButton>
        </div>
      </section>
      <Footer />
    </main>
  );
}
