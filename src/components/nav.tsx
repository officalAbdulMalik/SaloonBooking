"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icon";

const on = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

const Count = ({ n }: { n: number }) => <span className="ml-auto flex h-6 min-w-6 items-center justify-center rounded-full bg-open px-1.5 text-[13px] text-white">{n}<span className="sr-only"> new</span></span>;

export function TopLinks({ items }: { items: [string, string, number?][] }) {
  const path = usePathname();
  return items.map(([label, href, n]) => (
    <Link key={href} href={href} aria-current={on(path, href) ? "page" : undefined} className="inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-ink underline-offset-8 decoration-[3px] aria-[current=page]:underline">
      {label}
      {Boolean(n) && <Count n={n!} />}
    </Link>
  ));
}

const TABS: [string, string, IconName][] = [["Home", "/", "store"], ["Find", "/find", "search"], ["Looks", "/looks", "star"], ["Bookings", "/bookings", "cal"], ["You", "/you", "user"]];

/** The phone app's tab bar. */
export function Tabs() {
  const path = usePathname();
  if (path.endsWith("/book")) return null; // booking has its own bar at the bottom
  return (
    <nav aria-label="Main" className="sticky bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      {TABS.map(([label, href, icon]) => (
        <Link key={href} href={href} aria-current={on(path, href) ? "page" : undefined} className="flex h-[68px] flex-col items-center justify-center gap-1 text-[13px] font-semibold text-muted aria-[current=page]:text-open">
          <Icon name={icon} size={22} />
          {label}
        </Link>
      ))}
    </nav>
  );
}

export type SideItem = [label: string, href: string, icon: IconName, unread?: number];
export function SideLinks({ items, dark = false }: { items: SideItem[]; dark?: boolean }) {
  const path = usePathname();
  const root = items[0][1];
  return items.map(([label, href, icon, n]) => {
    const here = href === root ? path === root : on(path, href);
    return (
      <Link key={href} href={href} aria-current={here ? "page" : undefined} className={`flex min-h-11 flex-none items-center gap-3 rounded-lg px-3 text-[15px] font-semibold ${dark ? (here ? "bg-white text-ink" : "text-[#c2c7c3] hover:text-white") : here ? "bg-quiet text-ink" : "text-muted hover:text-ink"}`}>
        <Icon name={icon} />
        {label}
        {Boolean(n) && <Count n={n!} />}
      </Link>
    );
  });
}
