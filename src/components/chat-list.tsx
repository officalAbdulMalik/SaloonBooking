import Link from "next/link";
import { dayMonth, clock, toLocal } from "@/lib/time";
import { Avatar } from "./ui";

export type ChatRow = { id: string; name: string; photo: string | null; last: string | null; unread: number; at: Date };

export const chatTime = (at: Date, tz: string) => {
  const l = toLocal(at, tz);
  return l.date === toLocal(new Date(), tz).date ? clock(l.min) : `${dayMonth(l.date)}, ${clock(l.min)}`;
};

export const ChatList = ({ rows, href, chosen, tz }: { rows: ChatRow[]; href: (id: string) => string; chosen?: string; tz: (r: ChatRow) => string }) => (
  <ul>
    {rows.map((r) => (
      <li key={r.id} className="border-t border-line first:border-0">
        <Link href={href(r.id)} aria-current={r.id === chosen ? "true" : undefined} className="flex items-center gap-3.5 rounded-lg px-3 py-3.5 hover:bg-ground aria-[current=true]:bg-pale">
          <Avatar name={r.name} photo={r.photo} size={46} />
          <span className="min-w-0 flex-1">
            <span className="flex justify-between gap-3"><strong className="truncate font-semibold">{r.name}</strong><span className="flex-none text-[13px] text-muted">{chatTime(r.at, tz(r))}</span></span>
            <span className="flex items-center justify-between gap-3"><span className={`truncate text-[15px] ${r.unread ? "font-semibold" : "text-muted"}`}>{r.last}</span>{r.unread > 0 && <span className="flex h-6 min-w-6 flex-none items-center justify-center rounded-full bg-open px-1.5 text-[13px] font-semibold text-white">{r.unread}<span className="sr-only"> unread</span></span>}</span>
          </span>
        </Link>
      </li>
    ))}
  </ul>
);
