import Link from "next/link";
import type { Look } from "@/lib/looks";
import { length, money } from "@/lib/time";
import { Photo } from "./ui";

export const LookCard = ({ look, price = false }: { look: Look; price?: boolean }) => (
  <Link href={`/looks/${look.key}`} className="group flex flex-col gap-2.5">
    <span className="relative block aspect-[4/5] overflow-hidden rounded-[10px] sm:aspect-[9/10]">
      <Photo src={look.photo} pos={look.pos} sizes="(min-width: 1024px) 400px, 50vw" />
    </span>
    <span>
      <span className="text-[17px] font-semibold underline-offset-4 group-hover:underline">{look.name}</span>
      <span className="flex flex-wrap justify-between gap-x-2 text-[15px] text-muted">
        About {length(look.min)}
        {price && <strong className="font-semibold text-ink">From {money(look.fromCents)}</strong>}
      </span>
    </span>
  </Link>
);
