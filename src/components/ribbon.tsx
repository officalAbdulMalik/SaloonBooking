import type { ReactNode } from "react";
import type { Span } from "@/lib/availability";
import { clock } from "@/lib/time";

/** One line is one day. Green is open, ink is yours, hatching is taken or closed. */
export type Piece = Span & { kind: "open" | "pale" | "soft" | "mine" | "wait" | "work" | "dev"; label?: string; title?: string };
export type Range = { from: number; to: number };
export const DAY: Range = { from: 540, to: 1200 };

/** The usual nine to eight, stretched when somebody starts earlier or finishes later. */
export const rangeFor = (spans: (Span | null | undefined)[]): Range =>
  spans.reduce<Range>((r, s) => (s ? { from: Math.min(r.from, Math.floor(s.start / 60) * 60), to: Math.max(r.to, Math.ceil(s.end / 60) * 60) } : r), DAY);

export const place = (s: Span, r: Range) => {
  const a = Math.max(s.start, r.from);
  const b = Math.min(s.end, r.to);
  const w = r.to - r.from;
  return { left: `${((a - r.from) / w) * 100}%`, width: `calc(${(Math.max(0, b - a) / w) * 100}% - 2px)` };
};

const LOOK: Record<Piece["kind"], string> = {
  open: "bg-open text-white",
  pale: "bg-pale text-deep",
  soft: "bg-soft text-deep",
  mine: "bg-ink text-white",
  wait: "border border-dashed border-ink bg-sand text-ink",
  work: "bg-booked text-ink",
  dev: "border border-dashed border-dash bg-sand text-ink",
};

export const Hours = ({ range = DAY, className = "" }: { range?: Range; className?: string }) => (
  <div aria-hidden="true" className={`flex text-xs font-medium text-muted tabular-nums ${className}`}>
    {Array.from({ length: (range.to - range.from) / 60 }, (_, i) => (
      <span key={i} className="min-w-0 flex-1">{clock(range.from + i * 60).split(":")[0]}</span>
    ))}
  </div>
);

export function Ribbon({ pieces, range = DAY, height = 40, hours = false, label, children }: { pieces: Piece[]; range?: Range; height?: number; hours?: boolean; label?: string; children?: ReactNode }) {
  const say = label ?? (pieces.length ? pieces.map((p) => `${p.title ?? WORD[p.kind]} ${clock(p.start)} to ${clock(p.end)}`).join(", ") : "Nothing open");
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {hours && <Hours range={range} />}
      <div role="img" aria-label={say} className="hatch relative overflow-hidden rounded-md" style={{ height }}>
        {pieces.map((p, i) => (
          <span key={i} title={`${p.title ? p.title + ", " : ""}${clock(p.start)} to ${clock(p.end)}`} style={place(p, range)} className={`@container absolute inset-y-0 flex items-center overflow-hidden whitespace-nowrap rounded-md text-[13px] font-semibold tabular-nums ${LOOK[p.kind]}`}>
            {p.label && <PieceText>{p.label}</PieceText>}
          </span>
        ))}
        {children}
      </div>
    </div>
  );
}
/** Shows a label only when its piece is wide enough to hold it. */
export const PieceText = ({ children }: { children: string }) => (
  <span className={`hidden px-1.5 ${children.length <= 5 ? "@min-[40px]:inline" : children.length <= 8 ? "@min-[68px]:inline" : "@min-[96px]:inline"}`}>{children}</span>
);
const WORD: Record<Piece["kind"], string> = { open: "Open", pale: "Open", soft: "Open", mine: "You", wait: "Waiting", work: "Booked", dev: "Colour developing" };

export const Key = ({ items }: { items: ["open" | "soft" | "taken" | "mine" | "work" | "dev" | "outline", string][] }) => (
  <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
    {items.map(([k, t]) => (
      <span key={t} className="inline-flex items-center gap-2">
        <span className={`h-3 w-6 rounded-[3px] ${k === "taken" ? "hatch" : k === "outline" ? "border border-open bg-white" : LOOK[k]}`} />
        {t}
      </span>
    ))}
  </div>
);
