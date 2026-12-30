import type { Metadata } from "next";
import { desc, eq, ne, sql } from "drizzle-orm";
import { settleReview } from "@/actions/admin";
import { Rows } from "@/components/bars";
import { Head } from "@/components/shell";
import { ActionForm, Submit } from "@/components/submit";
import { Empty, Photo, Section, Stats, Tag } from "@/components/ui";
import { getDb } from "@/db";
import { bookings, reviews, salons, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { HOME_TZ } from "@/lib/market";
import { dayMonthLong, toLocal } from "@/lib/time";

export const metadata: Metadata = { title: "Reviews" };

export default async function Reviews() {
  await requireAdmin();
  const db = await getDb();
  const full = () => db.select({ r: reviews, salon: salons.name, who: users.name, title: bookings.title }).from(reviews).innerJoin(salons, eq(salons.id, reviews.salonId)).innerJoin(bookings, eq(bookings.id, reviews.bookingId)).leftJoin(users, eq(users.id, reviews.userId));
  const [spread, reported, removed] = await Promise.all([
    db.select({ stars: reviews.rating, n: sql<number>`count(*)::int`, recent: sql<number>`count(*) filter (where ${reviews.createdAt} > now() - interval '7 days')::int` }).from(reviews).where(ne(reviews.status, "removed")).groupBy(reviews.rating),
    full().where(eq(reviews.status, "reported")).orderBy(desc(reviews.createdAt)),
    full().where(eq(reviews.status, "removed")).orderBy(desc(reviews.createdAt)).limit(10),
  ]);
  const total = spread.reduce((n, s) => n + s.n, 0);
  const item = ({ r, salon, who, title }: (typeof reported)[number]) => (
    <article key={r.id} className="card flex flex-col gap-3.5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><strong className="text-lg font-semibold">{salon}</strong><p className="text-[15px] text-muted">{title}, by {who || "a customer"}, {dayMonthLong(toLocal(r.createdAt, HOME_TZ).date)}</p></div><Tag tone="warn">{r.rating} out of 5</Tag></div>
      <p className="text-lg">{r.body || r.tags.join(", ") || "No words, just stars."}</p>
      {r.photo && <span className="relative block h-[180px] w-[150px] overflow-hidden rounded-xl"><Photo src={r.photo} alt={`Photo from ${who?.split(" ")[0] || "a customer"}`} sizes="150px" /></span>}
      {r.reportReason && <p className="rounded-lg bg-ground px-4 py-3"><strong className="font-semibold">Why the salon reported it:</strong> {r.reportReason}</p>}
      <ActionForm action={settleReview} label="Decide on this review" className="flex flex-wrap gap-2"><input type="hidden" name="id" value={r.id} />{r.status === "reported" ? <><Submit name="to" value="live" kind="line">Keep it</Submit><Submit name="to" value="removed">Take it down</Submit></> : <Submit name="to" value="live" kind="line">Put it back</Submit>}</ActionForm>
    </article>
  );
  return (
    <>
      <Head title="Reviews" sub="Only people who finished a visit can leave one" />
      <Stats items={[["Average rating", total ? (spread.reduce((n, s) => n + s.n * s.stars, 0) / total).toFixed(1) : "None"], ["All reviews", total.toLocaleString("en-US")], ["New this week", spread.reduce((n, s) => n + s.recent, 0)], ["Reported", reported.length]]} />
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4"><h2 className="text-2xl">Reported, waiting for you</h2>{reported.length ? reported.map(item) : <div className="card px-6"><Empty title="Nothing reported">When a salon reports a review, it lands here.</Empty></div>}{removed.length > 0 && <><h2 className="mt-4 text-2xl">Taken down</h2>{removed.map(item)}</>}</div>
        <Section title="All ratings"><Rows items={[5, 4, 3, 2, 1].map((s) => { const n = spread.find((x) => x.stars === s)?.n ?? 0; return { key: String(s), label: `${s} ${s === 1 ? "star" : "stars"}`, value: n, text: `${total ? Math.round((n / total) * 100) : 0}%` }; })} /></Section>
      </div>
    </>
  );
}
