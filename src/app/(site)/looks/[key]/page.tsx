import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SaveButton } from "@/components/save-button";
import { Empty, LinkButton, Photo } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { LOOKS } from "@/lib/looks";
import { nextDayWithRoom } from "@/lib/market";
import { isSaved } from "@/lib/people";
import { clock, length, longDay, money } from "@/lib/time";

type Props = PageProps<"/looks/[key]">;
const find = async (p: Props["params"]) => {
  const { key } = await p;
  return LOOKS.find((l) => l.key === key);
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await find(params))?.name };
}

export default async function LookPage({ params }: Props) {
  const look = await find(params);
  if (!look) notFound();
  const user = await currentUser();
  const [{ date, found }, saved] = await Promise.all([nextDayWithRoom(look.service), isSaved(user, "look", look.key)]);
  return (
    <main id="main" className="wrap grid gap-8 py-6 md:grid-cols-2 md:gap-12 md:py-12">
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl"><Photo src={look.photo} alt={look.name} pos={look.pos} sizes="(min-width: 768px) 600px, 100vw" priority /></div>
      <div className="flex flex-col gap-6 md:justify-center">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-[clamp(34px,4.4vw,56px)]">{look.name}</h1>
          <SaveButton kind="look" id={look.key} saved={saved} />
        </div>
        <p className="text-lg text-muted">{look.about}</p>
        <p className="text-lg"><strong className="font-semibold">About {length(look.min)}</strong>, from {money(look.fromCents)}</p>
        <section>
          <h2 className="mb-2 text-[22px]">Who does it</h2>
          {found.length ? (
            <ul>
              {found.map((s) => (
                <li key={s.id} className="border-t border-line">
                  <Link href={`/salons/${s.slug}/book?services=${s.serviceId}&date=${date}`} className="flex items-center gap-3.5 py-3">
                    <span className="relative size-12 flex-none overflow-hidden rounded-lg"><Photo src={s.photo} sizes="48px" /></span>
                    <span className="flex-1"><strong className="font-semibold">{s.name}</strong><span className="block text-[15px] text-muted">{s.starts.length ? `${longDay(date)}, ${clock(s.starts[0])}` : "No room that day"}</span></span>
                    <strong className="font-semibold">{money(s.fromCents)}</strong>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty title="No one near you yet">Try another look, or check back soon.</Empty>}
        </section>
        <LinkButton href={`/find?service=${encodeURIComponent(look.service)}`} className="self-start">Find a time for this</LinkButton>
      </div>
    </main>
  );
}
