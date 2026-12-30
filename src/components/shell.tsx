import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/actions/auth";
import type { IconName } from "./icon";
import { SideLinks } from "./nav";
import { Submit } from "./submit";
import { Logo } from "./ui";

/** The frame around the salon panel and the admin panel. */
export const Shell = ({ items, who, dark = false, children }: { items: [string, string, IconName][]; who: ReactNode; dark?: boolean; children: ReactNode }) => (
  <div className="min-h-dvh bg-ground lg:grid lg:grid-cols-[236px_1fr]">
    <aside className={`flex min-w-0 flex-col gap-2 px-4 py-3 lg:sticky lg:top-0 lg:h-dvh lg:gap-6 lg:py-6 ${dark ? "bg-ink text-white" : "border-b border-line bg-white lg:border-b-0 lg:border-r"}`}>
      <div className="flex items-center justify-between"><Logo light={dark} /><Link href="/you" className="inline-flex min-h-11 items-center text-[15px] font-semibold lg:hidden">Account</Link></div>
      <nav aria-label={dark ? "Admin" : "Salon"} className="noscroll -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-1 lg:flex-col lg:px-0"><SideLinks items={items} dark={dark} /></nav>
      <div className="hidden flex-col gap-3 lg:flex">
        {who}
        <form action={signOut}><Submit kind="ghost" icon="out" className={`!px-3 ${dark ? "!text-[#c2c7c3]" : "!text-muted"}`}>Sign out</Submit></form>
      </div>
    </aside>
    <main id="main" className="flex min-w-0 flex-col gap-5 px-5 py-6 sm:px-8 sm:py-8">{children}</main>
  </div>
);

export const Head = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div><h1 className="text-[clamp(28px,3vw,34px)]">{title}</h1>{sub && <p className="mt-1 text-muted">{sub}</p>}</div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);
