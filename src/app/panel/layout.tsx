import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { Photo } from "@/components/ui";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { unread } from "@/lib/chat";

export const metadata: Metadata = { title: { default: "Salon panel", template: "%s · Salon panel" } };
const NOTE = {
  waiting: "Your salon is waiting for approval. Add your services, chairs and hours now, and it’s ready the moment we open it.",
  paused: "Your page is paused, so customers can’t book. Write to us from the help page to open it again.",
  declined: "We couldn’t list this salon. Write to us from the help page if something has changed.",
};

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const { salon, role } = await requireStaff();
  const owner = role === "owner";
  const news = owner ? await unread(await getDb(), { salonId: salon.id }) : 0;
  return (
    <Shell
      items={!owner ? [["Today", "/panel", "clock"], ["Calendar", "/panel/calendar", "cal"], ["New booking", "/panel/new", "plus"], ["Block time", "/panel/block", "x"]] : [["Today", "/panel", "clock"], ["Calendar", "/panel/calendar", "cal"], ["Messages", "/panel/messages", "chat", news], ["Clients", "/panel/clients", "users"], ["Services", "/panel/services", "cut"], ["Team", "/panel/team", "user"], ["Reports", "/panel/reports", "chart"], ["Online booking", "/panel/settings", "gear"]]}
      who={
        <Link href={salon.status === "live" ? `/salons/${salon.slug}` : owner ? "/panel/settings" : "/panel"} className="flex items-center gap-3 border-t border-line pt-4">
          <span className="relative size-10 flex-none overflow-hidden rounded-lg"><Photo src={salon.photo} sizes="40px" /></span>
          <span className="min-w-0 text-[15px]"><strong className="block truncate font-semibold">{salon.name}</strong><span className="block truncate text-sm text-muted">{salon.status === "live" ? "See your page" : salon.area}</span></span>
        </Link>
      }
    >
      {salon.status !== "live" && <p role="status" className="rounded-xl bg-warn px-5 py-4 font-medium text-warnink">{NOTE[salon.status]}</p>}
      {children}
    </Shell>
  );
}
