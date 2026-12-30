import Link from "next/link";
import type { ReactNode } from "react";
import type { User } from "@/db/schema";
import { CATEGORIES } from "@/lib/looks";
import { Tabs, TopLinks } from "./nav";
import { Avatar, LinkButton, Logo } from "./ui";

export function SiteHeader({ user, panel, unread = 0 }: { user: User | null; unread?: number; panel?: { href: string; label: string } }) {
  return (
    <header className="border-b border-line bg-white">
      <div className="wrap-wide flex min-h-[68px] items-center justify-between gap-7 py-2">
        <Logo />
        <nav aria-label="Main" className="hidden flex-1 gap-6 md:flex">
          <TopLinks items={user ? [["Find a salon", "/find"], ["Looks", "/looks"], ["My bookings", "/bookings"], ["Messages", "/messages", unread], ["Saved", "/you"]] : [["Find a salon", "/find"], ["Looks", "/looks"], ["For salons", "/for-salons"], ["Help", "/help"]]} />
        </nav>
        <div className="flex items-center gap-4">
          {panel && <Link href={panel.href} className="hidden min-h-11 items-center text-[15px] font-semibold underline underline-offset-4 sm:inline-flex">{panel.label}</Link>}
          {user ? (
            <Link href="/you" className="inline-flex min-h-11 items-center gap-2.5 text-[15px] font-semibold">
              <Avatar name={user.name || user.email} photo={user.photo} size={38} />
              <span className="hidden sm:inline">{user.name || "Your account"}</span>
            </Link>
          ) : (
            <>
              <Link href="/sign-in" className="inline-flex min-h-11 items-center whitespace-nowrap text-[15px] font-semibold">Sign in</Link>
              <span className="hidden sm:block"><LinkButton href="/find">Find a time</LinkButton></span>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  const first = (c: string) => CATEGORIES.find((x) => x.name === c)!.services[0];
  const cols: [string, [string, string][]][] = [
    ["Book", ["Hair", "Barber", "Nails", "Skin", "Brows and lashes"].map((c) => [c, `/find?service=${encodeURIComponent(first(c))}`])],
    ["SaloonBooking", [["About", "/about"], ["Looks", "/looks"], ["Help and contact", "/help"], ["Terms", "/terms"], ["Privacy", "/privacy"]]],
    ["For salons", [["How it works", "/for-salons"], ["Pricing", "/for-salons#pricing"], ["List your salon", "/list-your-salon"], ["Salon sign in", "/sign-in?next=/panel"]]],
  ];
  return (
    <footer className="bg-ink text-white">
      <div className="wrap grid gap-8 pb-10 pt-16 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-2.5">
          <Logo light />
          <p className="max-w-[220px] text-[15px] text-[#c2c7c3]">Salon time, shown as it really is.</p>
        </div>
        {cols.map(([title, links]) => (
          <div key={title}>
            <h2 className="mb-2 text-[15px] tracking-normal">{title}</h2>
            <ul>{links.map(([t, h]) => <li key={t}><Link href={h} className="inline-flex min-h-9 items-center text-[15px] text-[#c2c7c3] hover:text-white">{t}</Link></li>)}</ul>
          </div>
        ))}
      </div>
      <p className="wrap pb-7 text-sm text-[#a9aeaa]">© {new Date().getFullYear()} SaloonBooking</p>
    </footer>
  );
}

export const Page = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    <Tabs />
  </>
);

/** Shows a colour appointment and what the stylist can do while it develops. */
export function SplitDemo({ dark = false }: { dark?: boolean }) {
  const row = (label: string, bits: [number, string, string, string][]) => (
    <div className="flex flex-col gap-1.5">
      <span className={`text-sm font-semibold ${dark ? "text-[#c2c7c3]" : "text-muted"}`}>{label}</span>
      <div className="flex h-14 gap-[3px]">
        {bits.map(([w, a, b, cls], i) => (
          <div key={i} style={{ flexGrow: w }} className={`min-w-0 basis-0 overflow-hidden rounded-md px-2.5 py-2 text-[13px] font-semibold leading-tight ${cls}`}>{a}<br />{b}</div>
        ))}
      </div>
    </div>
  );
  const busy = dark ? "bg-white text-ink" : "bg-ink text-white";
  const gone = dark ? "bg-white/10 text-[#c2c7c3]" : "bg-ground text-muted";
  return (
    <div className="flex flex-col gap-5">
      {row("One colour appointment, 2 hours", [[45, "Colour on", "45 min", busy], [35, "Developing", "35 min", "border border-dashed border-dash bg-sand text-ink"], [40, "Rinse, finish", "40 min", busy]])}
      {row("What your stylist can do meanwhile", [[45, "With client", "", gone], [35, "Dry trim", "30 min", "bg-mint text-ink"], [40, "With client", "", gone]])}
    </div>
  );
}
