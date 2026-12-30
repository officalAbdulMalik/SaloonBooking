/**
 * The heart of the product: which pieces of a stylist's day can take this visit.
 * Everything here is plain arithmetic on minutes after midnight, so it can be tested without a database.
 */
export type Span = { start: number; end: number };
/** A stretch of a visit. While colour develops the client waits, but the stylist's hands are free. */
export type Part = { label: string; kind: "work" | "dev"; min: number };
export type ServiceShape = { name: string; applyMin: number; developMin: number; finishMin: number };

export const STEP = 15;

export function partsOf(services: ServiceShape[]): Part[] {
  return services.flatMap((s): Part[] =>
    s.developMin > 0
      ? [
          { label: `${s.name} goes on`, kind: "work", min: s.applyMin },
          { label: "Develops, you relax", kind: "dev", min: s.developMin },
          ...(s.finishMin > 0 ? [{ label: "Rinse and finish", kind: "work" as const, min: s.finishMin }] : []),
        ]
      : [{ label: s.name, kind: "work", min: s.applyMin + s.finishMin }],
  );
}

export const totalMin = (parts: Part[]) => parts.reduce((n, p) => n + p.min, 0);

/** The stretches that need the stylist, with neighbours joined. */
export function busySpans(parts: Part[], start: number, openDeveloping: boolean): Span[] {
  const out: Span[] = [];
  let t = start;
  for (const p of parts) {
    const end = t + p.min;
    if (p.kind === "work" || !openDeveloping) {
      const last = out.at(-1);
      if (last && last.end === t) last.end = end;
      else out.push({ start: t, end });
    }
    t = end;
  }
  return out;
}

/** What is left of the working hours once the busy stretches are taken out. */
export function freeSpans(hours: Span | null, busy: Span[], notBefore = 0): Span[] {
  if (!hours) return [];
  const out: Span[] = [];
  let t = Math.max(hours.start, notBefore);
  for (const b of [...busy].sort((a, z) => a.start - z.start)) {
    if (b.start >= hours.end) break;
    if (b.start > t) out.push({ start: t, end: b.start });
    t = Math.max(t, b.end);
  }
  if (t < hours.end) out.push({ start: t, end: hours.end });
  return out;
}

export function fitsAt(hours: Span | null, busy: Span[], parts: Part[], start: number, openDeveloping: boolean) {
  if (!hours || !parts.length || start < hours.start || start + totalMin(parts) > hours.end) return false;
  return busySpans(parts, start, openDeveloping).every((s) => busy.every((b) => s.end <= b.start || s.start >= b.end));
}

/** Start times worth offering: on the quarter hour, and right as a gap opens so no minutes are stranded. */
export function startTimes(hours: Span | null, busy: Span[], parts: Part[], openDeveloping: boolean, notBefore = 0): number[] {
  if (!hours || !parts.length) return [];
  const first = Math.max(hours.start, notBefore);
  const tries = new Set<number>();
  for (let t = Math.ceil(first / STEP) * STEP; t < hours.end; t += STEP) tries.add(t);
  for (const f of freeSpans(hours, busy, notBefore)) if (f.start % 5 === 0) tries.add(f.start);
  return [...tries].sort((a, b) => a - b).filter((t) => t >= first && fitsAt(hours, busy, parts, t, openDeveloping));
}

export function union(spans: Span[]): Span[] {
  const out: Span[] = [];
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    const last = out.at(-1);
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else out.push({ ...s });
  }
  return out;
}

/** The green pieces on the day line: every minute covered by at least one visit that would fit. */
export const openPieces = (starts: number[], min: number) => union(starts.map((s) => ({ start: s, end: s + min })));

export function depositFor(salon: { depositRule: "none" | "long" | "all"; depositCents: number }, minutes: number, total: number) {
  if (salon.depositRule === "none" || (salon.depositRule === "long" && minutes <= 90)) return 0;
  return Math.min(salon.depositCents, total);
}
