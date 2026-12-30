/** Salons think in wall-clock minutes; the database stores instants. These convert between the two. */

const cache = new Map<string, Intl.DateTimeFormat>();
function parts(tz: string) {
  let f = cache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    cache.set(tz, f);
  }
  return f;
}

export function toLocal(at: Date, tz: string): { date: string; min: number } {
  const p: Record<string, string> = {};
  for (const x of parts(tz).formatToParts(at)) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

export function toInstant(date: string, min: number, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const wall = Date.UTC(y, m - 1, d, 0, min);
  const offset = (t: number) => {
    const l = toLocal(new Date(t), tz);
    const [ly, lm, ld] = l.date.split("-").map(Number);
    return Date.UTC(ly, lm - 1, ld, 0, l.min) - t;
  };
  const first = wall - offset(wall);
  return new Date(wall - offset(first));
}

export const today = (tz: string, now = new Date()) => toLocal(now, tz).date;

const noon = (date: string) => new Date(`${date}T12:00:00Z`);

export function addDays(date: string, n: number) {
  const d = noon(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const weekday = (date: string) => noon(date).getUTCDay();
export const daysBetween = (a: string, b: string) => Math.round((noon(b).getTime() - noon(a).getTime()) / 864e5);
export const isDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(noon(s).getTime()) && noon(s).toISOString().slice(0, 10) === s;

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o });
  return (date: string) => f.format(noon(date)).replace(",", "");
};
export const longDay = fmt({ weekday: "long", day: "numeric", month: "long" });
export const shortDay = fmt({ weekday: "short", day: "numeric" });
export const dayMonth = fmt({ day: "numeric", month: "short" });
export const dayMonthLong = fmt({ day: "numeric", month: "long" });
export const weekdayName = fmt({ weekday: "long" });

/** 780 becomes "1:00". The design leaves out am and pm because a salon day never repeats an hour. */
export function clock(min: number) {
  const h = Math.floor(min / 60) % 24;
  return `${((h + 11) % 12) + 1}:${String(min % 60).padStart(2, "0")}`;
}
export function length(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h} h` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" ");
}
export const money = (cents: number) =>
  "$" + (cents / 100).toLocaleString("en-US", cents % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 });
