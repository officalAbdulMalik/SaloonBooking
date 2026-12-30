import "server-only";
import { and, desc, eq, inArray, isNotNull, isNull, like, ne, notInArray, or, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { tips, bookings, reviews, salons, saved, services, memberships, stylistInvites, stylists, users, waitlist, outbox, chairTime, type Salon, type User } from "@/db/schema";
import { checkStripe } from "@/actions/panel";
import { ownersOf } from "./notices";
import { depositFor, openPieces, partsOf, startTimes, totalMin } from "./availability";
import { invitesFor, mySalon } from "./auth";
import { findUser, freeToChange, isUpcoming } from "./booking";
import { COUNTRIES } from "./countries";
import { chats, readChat, unread } from "./chat";
import { firebaseConfig, firebaseEmulator, isDemo, paymentsOn, siteUrl } from "./env";
import { CATEGORIES, LOOK_GROUPS, LOOKS, REVIEW_TAGS } from "./looks";
import { areas, DEFAULT_SERVICE, findSalons, getSalon, HOME_TZ, nextDayWithRoom, openDays, openWeek, ratings, serviceNames, workingDays, type OpenDay } from "./market";
import { clientRows, dayBoard, finished, monday, nowIn, satWith, standing, tipsSince } from "./panel";
import { canTip, depositOf, heldOf, returnedOf, settlePayment, settleTips, tipsOf } from "./payments";
import { isSaved, visits, waiting, type Visit } from "./people";
import { canDo, loadChairs, loadServices, type Chair } from "./schedule";
import { addDays, isDate, today, toLocal, weekday } from "./time";

/**
 * What the phone app reads. Each view answers one screen.
 * Days and minutes are always the salon's own wall clock, so the app never has to think about time zones.
 */
type Ask = { user: User | null; q: URLSearchParams };
type Staff = { user: User; salon: Salon; stylistId: string | null; q: URLSearchParams };
/** Returned when the thing asked for isn't there, or isn't theirs to see. */
export const MISSING = Symbol("missing");
export const SIGN_IN = Symbol("sign in");

const face = (c: Pick<Chair, "id" | "name" | "title" | "photo">) => ({ id: c.id, name: c.name, title: c.title, photo: c.photo });
const place = (s: Salon) => ({ slug: s.slug, name: s.name, area: s.area, address: s.address, phone: s.phone, photo: s.photo, about: s.about, cancelHours: s.cancelHours });
const visitOf = async (v: Visit) => (await visitsOf([v]))[0];

async function visitsOf(list: Visit[]) {
  const db = await getDb();
  const all = list.map((v) => v.booking.id);
  const [paid, thanks] = await Promise.all([depositOf(db, all), tipsOf(db, all)]);
  return list.map(({ booking: b, salon, stylist, reviewed }) => {
    const at = toLocal(b.startsAt, salon.timezone);
    const money = paid.get(b.id);
    const upcoming = isUpcoming(b);
    const tipCents = thanks.get(b.id) ?? 0;
    return {
      ref: b.ref, status: b.status, title: b.title, note: b.note, lines: b.lines, parts: b.parts, serviceIds: b.serviceIds,
      date: at.date, start: at.min, end: at.min + (b.endsAt.getTime() - b.startsAt.getTime()) / 60000, startsAt: b.startsAt, endsAt: b.endsAt,
      totalCents: b.totalCents, depositCents: b.depositCents, deposit: money ? { status: money.status, cents: money.cents, url: money.url, held: heldOf(money), back: returnedOf(money), keep: Math.min(money.keepCents ?? money.cents, money.cents) } : null,
      heldUntil: b.payBy ? toLocal(b.payBy, salon.timezone).min : null,
      upcoming, canChange: upcoming && freeToChange(b, salon), live: ["pending", "confirmed", "arrived"].includes(b.status), reviewed, tipCents, canTip: canTip(b, salon, tipCents),
      salon: place(salon), stylist: face(stylist),
    };
  });
}

/** The eight days somebody works, from the one asked for, with every start that fits. */
async function choices(salon: Salon, chairs: Chair[], parts: ReturnType<typeof partsOf>, asked: string | null, opts: { ignore?: string; desk?: boolean } = {}) {
  const first = today(salon.timezone);
  const last = addDays(first, salon.maxAheadDays);
  const from = isDate(asked) && asked >= first && asked <= last ? asked : first;
  const days = await openDays(salon, chairs, workingDays(salon, chairs, 8, from), opts);
  const line = (d: OpenDay) => (c: Chair) => {
    const x = d.chairs.find((y) => y.id === c.id)!;
    const starts = d.notBefore === null ? [] : startTimes(x.hours, x.busy, parts, salon.openDeveloping, d.notBefore);
    return { ...face(c), hours: x.hours, starts, pieces: openPieces(starts, totalMin(parts)) };
  };
  return { first, last, days: days.map((d) => ({ date: d.date, chairs: chairs.map(line(d)) })) };
}

const ids = (q: URLSearchParams) => [...new Set((q.get("services") ?? "").split(",").filter(Boolean))].slice(0, 6);

/** Services on the menu, in the order they were ticked. */
async function picked(salon: Salon, wanted: string[]) {
  const menu = await loadServices(await getDb(), [salon.id]);
  return wanted.map((id) => menu.find((s) => s.id === id)).filter((s) => s !== undefined);
}

const open = {
  async config() {
    const [names, places] = await Promise.all([serviceNames(), areas()]);
    return {
      firebaseKey: firebaseConfig()?.apiKey ?? null, firebaseEmulator: firebaseEmulator(), demo: isDemo(), site: siteUrl(),
      looks: LOOKS, lookGroups: LOOK_GROUPS, categories: CATEGORIES.map((c) => c.name), reviewTags: REVIEW_TAGS, services: names, areas: places, today: today(HOME_TZ),
    };
  },
  async home({ user }: Ask) {
    const [{ date, found }, mine, news] = await Promise.all([nextDayWithRoom(), user ? visits(user.id) : [], user ? alerts(user) : null]);
    const next = mine.filter((v) => isUpcoming(v.booking) || v.booking.status === "arrived").at(-1);
    return { next: next ? await visitOf(next) : null, date, service: DEFAULT_SERVICE, open: found.filter((f) => f.starts.length), alerts: news ? news.offers.length + news.unread : 0 };
  },
  async find({ q }: Ask) {
    const first = today(HOME_TZ);
    const last = addDays(first, 56);
    const service = q.get("service") || DEFAULT_SERVICE;
    const asked = q.get("date");
    if (isDate(asked) && asked >= first && asked <= last) return { service, first, last, date: asked, found: await findSalons({ service, date: asked, area: q.get("area") || undefined }) };
    const next = await nextDayWithRoom(service);
    return { service, first, last, date: next.date, found: q.get("area") ? await findSalons({ service, date: next.date, area: q.get("area")! }) : next.found };
  },
  async look({ user, q }: Ask) {
    const look = LOOKS.find((l) => l.key === q.get("key"));
    if (!look) return MISSING;
    const [{ date, found }, kept] = await Promise.all([nextDayWithRoom(look.service), isSaved(user, "look", look.key)]);
    const db = await getDb();
    const [service] = found.length ? await db.select().from(services).where(eq(services.id, found[0].serviceId)) : [];
    return { look, saved: kept, date, found, parts: service ? partsOf([service]) : [] };
  },
  async salon({ user, q }: Ask) {
    const salon = await getSalon(q.get("slug") ?? "");
    if (!salon) return MISSING;
    const db = await getDb();
    const [chairs, menu, stars, kept, said] = await Promise.all([
      loadChairs(db, [salon.id]),
      loadServices(db, [salon.id]),
      ratings(),
      isSaved(user, "salon", salon.slug),
      db.select({ rating: reviews.rating, body: reviews.body, photo: reviews.photo, at: reviews.createdAt, name: users.name, title: bookings.title }).from(reviews).innerJoin(bookings, eq(bookings.id, reviews.bookingId)).leftJoin(users, eq(users.id, reviews.userId)).where(and(eq(reviews.salonId, salon.id), ne(reviews.status, "removed"), or(ne(reviews.body, ""), isNotNull(reviews.photo)))).orderBy(desc(reviews.createdAt)).limit(6),
    ]);
    const hours = Array.from({ length: 7 }, (_, w) => {
      const h = chairs.flatMap((c) => c.hours[w] ?? []);
      return h.length ? { start: Math.min(...h.map((x) => x.start)), end: Math.max(...h.map((x) => x.end)) } : null;
    });
    const now = nowIn(salon);
    return {
      salon: { ...place(salon), gallery: salon.gallery, autoConfirm: salon.autoConfirm, deposit: paymentsOn() && salon.takesDeposits && salon.depositRule !== "none" ? { rule: salon.depositRule, cents: salon.depositCents } : null },
      rating: stars.get(salon.id) ?? null, saved: kept, chairs: chairs.map(face), hours, weekday: weekday(now.date), now: now.min,
      menu: menu.map((s) => ({ id: s.id, name: s.name, category: s.category, cents: s.priceCents, minutes: totalMin(partsOf([s])) })),
      week: await openWeek(salon, chairs, menu, workingDays(salon, chairs, 5)),
      reviews: said.map((r) => ({ ...r, name: r.name?.split(" ")[0] || "A customer", at: toLocal(r.at, salon.timezone).date })),
    };
  },
  /** Start times for the services ticked. */
  async times({ q }: Ask) {
    const salon = await getSalon(q.get("slug") ?? "");
    if (!salon) return MISSING;
    const chosen = await picked(salon, ids(q));
    if (!chosen.length) return MISSING;
    const parts = partsOf(chosen);
    const total = chosen.reduce((n, s) => n + s.priceCents, 0);
    const all = await loadChairs(await getDb(), [salon.id]);
    const able = all.filter((c) => canDo(c, chosen.map((s) => s.id)));
    return {
      salon: { ...place(salon), autoConfirm: salon.autoConfirm }, parts, minutes: totalMin(parts), totalCents: total,
      lines: chosen.map((s) => ({ id: s.id, name: s.name, cents: s.priceCents })),
      depositCents: paymentsOn() && salon.takesDeposits ? depositFor(salon, totalMin(parts), total) : 0,
      ...(await choices(salon, able, parts, q.get("date"))),
    };
  },
};

async function alerts(user: User) {
  const db = await getDb();
  const queue = await waiting(user.id);
  const [news, mine, chatting] = await Promise.all([
    db.select({ id: outbox.id, key: outbox.dedupeKey, title: outbox.subject, body: outbox.body, link: outbox.link, at: outbox.createdAt }).from(outbox).where(and(eq(outbox.email, user.email), or(isNull(outbox.expiresAt), gt(outbox.expiresAt, new Date())))).orderBy(desc(outbox.createdAt)).limit(30),
    visits(user.id),
    unread(db, { userId: user.id }),
  ]);
  const offers = queue.filter((w) => w.entry.status === "offered" && w.entry.offerStartsAt && w.entry.offerExpiresAt).map(waitOf);
  const recent = Date.now() - 60 * 864e5;
  const due = mine.filter((v) => v.booking.status === "done" && !v.reviewed && v.booking.endsAt.getTime() > recent);
  const items = [
    // An offer is shown at the top with its buttons, not as old news as well.
    ...news.filter((n) => !n.key.startsWith("offer:")).map((n) => ({ kind: n.key.split(":")[0], title: n.title, body: n.body.split("\n\n")[n.key.startsWith("chat:") ? 1 : 0] ?? "", path: n.link.replace(/^https?:\/\/[^/]+/, ""), at: n.at })),
    ...due.map((v) => ({ kind: "review", title: `How was your ${v.booking.title.charAt(0).toLowerCase() + v.booking.title.slice(1)}?`, body: `Leave ${v.stylist.name.split(" ")[0]} a review`, path: `/bookings/${v.booking.ref}#review`, at: v.booking.endsAt })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  return { offers, items, unread: chatting };
}

function waitOf({ entry: w, salon, service }: Awaited<ReturnType<typeof waiting>>[number]) {
  const offer = w.status === "offered" && w.offerStartsAt && w.offerExpiresAt ? { start: toLocal(w.offerStartsAt, salon.timezone).min, until: w.offerExpiresAt, secondsLeft: Math.max(0, Math.round((w.offerExpiresAt.getTime() - Date.now()) / 1000)) } : null;
  return { id: w.id, date: w.day, from: w.fromMin, to: w.toMin, service: service.name, cents: service.priceCents, minutes: totalMin(partsOf([service])), salon: place(salon), offer };
}

const signedIn = {
  async me({ user }: { user: User }) {
    const db = await getDb();
    const [mine, desk, invites, all, news] = await Promise.all([db.select().from(saved).where(eq(saved.userId, user.id)), mySalon(user.id), invitesFor(user.email), visits(user.id), unread(db, { userId: user.id })]);
    return {
      name: user.name, email: user.email, phone: user.phone, area: user.area, photo: user.photo, hair: user.hair, prefs: user.prefs, unread: news,
      looks: mine.filter((m) => m.kind === "look").length, salons: mine.filter((m) => m.kind === "salon").length,
      toReview: all.filter((v) => v.booking.status === "done" && !v.reviewed).length,
      work: desk && { salon: desk.salon.name, slug: desk.salon.slug, role: desk.role },
      invites: invites.map((i) => ({ id: i.stylistId, salon: i.salon.name, photo: i.salon.photo, as: i.stylist })),
    };
  },
  async bookings({ user }: { user: User }) {
    const queue = await waiting(user.id); // also lets go of anything that has run out
    const all = await visitsOf(await visits(user.id));
    return { due: all.filter((v) => v.status === "unpaid"), live: all.filter((v) => v.live).reverse(), waiting: queue.map(waitOf), past: all.filter((v) => !v.live && v.status !== "unpaid") };
  },
  async booking({ user, q }: { user: User; q: URLSearchParams }) {
    const db = await getDb();
    let [v] = await visits(user.id, q.get("ref") ?? "");
    if (!v) return MISSING;
    if (v.booking.status === "unpaid") {
      const [due] = [...(await depositOf(db, [v.booking.id])).values()];
      if (due?.status === "open") await settlePayment(db, due.sessionId).catch((e) => console.error("Payment check failed:", (e as Error).message));
      [v] = await visits(user.id, v.booking.ref);
    }
    if (v.booking.status === "done" && paymentsOn()) await settleTips(db, v.booking.id);
    return visitOf(v);
  },
  async move({ user, q }: { user: User; q: URLSearchParams }) {
    const [v] = await visits(user.id, q.get("ref") ?? "");
    if (!v || !isUpcoming(v.booking) || !freeToChange(v.booking, v.salon) || v.salon.status !== "live") return MISSING;
    const chairs = (await loadChairs(await getDb(), [v.salon.id])).filter((c) => c.id === v.booking.stylistId);
    return { visit: await visitOf(v), ...(await choices(v.salon, chairs, v.booking.parts, q.get("date"), { ignore: v.booking.id })) };
  },
  async saved({ user }: { user: User }) {
    const db = await getDb();
    const mine = await db.select().from(saved).where(eq(saved.userId, user.id));
    const slugs = mine.filter((m) => m.kind === "salon").map((m) => m.key);
    const rows = slugs.length ? await db.select().from(salons).where(and(eq(salons.status, "live"), inArray(salons.slug, slugs))).orderBy(salons.name) : [];
    return {
      looks: LOOKS.filter((l) => mine.some((m) => m.kind === "look" && m.key === l.key)),
      salons: await Promise.all(rows.map(async (s) => {
        const [chairs, menu] = await Promise.all([loadChairs(db, [s.id]), loadServices(db, [s.id])]);
        const week = await openWeek(s, chairs, menu, workingDays(s, chairs, 5));
        return { ...place(s), next: week.find((d) => d.pieces.length) ?? null };
      })),
    };
  },
  /** Everything paid by card, newest visit first. */
  async payments({ user }: { user: User }) {
    const mine = await visits(user.id), db = await getDb();
    // They often come here straight from Stripe's page, so ask how those went first.
    const open = mine.length ? await db.selectDistinct({ id: tips.bookingId }).from(tips).where(and(inArray(tips.bookingId, mine.map((v) => v.booking.id)), eq(tips.status, "open"))) : [];
    const due = [...(await depositOf(db, mine.filter((v) => v.booking.status === "unpaid").map((v) => v.booking.id))).values()].filter((d) => d.status === "open");
    await Promise.all([...open.map((t) => settleTips(db, t.id)), ...due.map((d) => settlePayment(db, d.sessionId).catch((e) => console.error("Payment check failed:", (e as Error).message)))]);
    const all = await visitsOf(open.length || due.length ? await visits(user.id) : mine);
    return { visits: all.filter((v) => v.tipCents || (v.deposit && (v.deposit.held || v.deposit.back))) };
  },
  alerts: ({ user }: { user: User }) => alerts(user),
  async chats({ user, q }: { user: User; q: URLSearchParams }) {
    const as = await sideOf(user, q);
    if (!as) return MISSING;
    return { chats: (await chats(await getDb(), as)).map(({ salon, person, ...c }) => ({ id: c.id, at: c.lastAt, last: c.last, unread: c.unread, name: "userId" in as ? salon.name : person.name, photo: "userId" in as ? salon.photo : person.photo })) };
  },
  async chat({ user, q }: { user: User; q: URLSearchParams }) {
    const as = await sideOf(user, q);
    const row = as && /^[0-9a-f-]{36}$/.test(q.get("id") ?? "") ? await readChat(await getDb(), q.get("id")!, as) : null;
    if (!row) return MISSING;
    const customer = row.side === "customer";
    const next = customer ? (await visits(user.id)).filter((v) => v.salon.id === row.salon.id && isUpcoming(v.booking)).at(-1) : undefined;
    const now = nowIn(row.salon).date;
    return {
      name: customer ? row.salon.name : row.user.name || "A customer", photo: customer ? row.salon.photo : row.user.photo, about: customer ? row.salon.address : "", phone: customer ? row.salon.phone : row.user.phone,
      next: next ? await visitOf(next) : null, today: now,
      messages: row.messages.map((m) => ({ id: m.id, mine: m.side === row.side, body: m.body, photo: m.photo, ...at(m.createdAt, row.salon.timezone) })),
    };
  },
};
const at = (d: Date, tz: string) => { const l = toLocal(d, tz); return { date: l.date, min: l.min }; };

/** Only owners speak for a salon. */
async function sideOf(user: User, q: URLSearchParams) {
  if (q.get("side") !== "salon") return { userId: user.id };
  const mine = await mySalon(user.id);
  return mine?.role === "owner" ? { salonId: mine.salon.id } : null;
}

/** The chair on screen: a stylist's own, or whichever one an owner is looking at. */
async function chairOf({ salon, stylistId, q }: Staff) {
  const all = await loadChairs(await getDb(), [salon.id]);
  const mine = stylistId ? all.filter((c) => c.id === stylistId) : all;
  return { all: mine, chair: mine.find((c) => c.id === q.get("chair")) ?? mine[0] };
}
const askedDay = (q: URLSearchParams, now: string) => { const d = q.get("date"); return isDate(d) ? d : now; };

async function hairOf(userId: string | null) {
  const person = userId ? await findUser(await getDb(), userId) : undefined;
  return { hair: person?.hair ?? {}, photo: person?.photo ?? null };
}

const staff = {
  async day(s: Staff) {
    const now = nowIn(s.salon);
    const date = askedDay(s.q, now.date);
    const { all, chair } = await chairOf(s);
    if (!chair) return { chairs: [], chair: null, date, today: now.date, now: now.min, owner: !s.stylistId, salon: s.salon.name };
    const [lane] = await dayBoard(s.salon, date, chair.id);
    const real = lane.visits.filter((v) => v.booking.status !== "no_show");
    return {
      chairs: all.map(face), chair: face(chair), date, today: now.date, now: now.min, owner: !s.stylistId, salon: s.salon.name, hours: lane.hours, blocks: lane.blocks, gaps: lane.gaps,
      visits: lane.visits.map((v) => ({ ref: v.booking.ref, client: v.client.name, title: v.booking.title, status: v.booking.status, start: v.start, end: v.end, parts: v.booking.parts })),
      clients: real.length, bookedCents: real.reduce((n, v) => n + v.booking.totalCents, 0), openMin: lane.gaps.reduce((n, g) => n + g.end - g.start, 0),
    };
  },
  /** Open pieces on a day, and the people waiting who could take them. */
  async gaps(s: Staff) {
    const now = nowIn(s.salon);
    const date = askedDay(s.q, now.date);
    const { all, chair } = await chairOf(s);
    const base = { date, today: now.date, chairs: all.map(face), owner: !s.stylistId, openDeveloping: s.salon.openDeveloping };
    if (!chair || date < now.date) return { ...base, chair: chair ? face(chair) : null, hours: null, gaps: [], waiting: [], visits: [] };
    const db = await getDb();
    const [lane] = await dayBoard(s.salon, date, chair.id);
    const list = await db.select({ w: waitlist, service: services, name: users.name }).from(waitlist).innerJoin(services, eq(services.id, waitlist.serviceId)).innerJoin(users, eq(users.id, waitlist.userId)).where(and(eq(waitlist.salonId, s.salon.id), eq(waitlist.day, date), eq(waitlist.status, "waiting"))).orderBy(waitlist.createdAt);
    const [day] = await openDays(s.salon, [chair], [date], { desk: true });
    const from = date === now.date ? now.min : 0;
    const spare = s.salon.openDeveloping ? lane.visits.filter((v) => ["confirmed", "arrived", "pending"].includes(v.booking.status)).flatMap((v) => {
      let t = v.start;
      return v.booking.parts.map((p) => ({ start: t, end: (t += p.min), dev: p.kind === "dev", client: v.client.name.split(" ")[0] })).filter((p) => p.dev && !lane.visits.some((o) => o !== v && o.start < p.end && o.end > p.start) && !lane.blocks.some((b) => b.start < p.end && b.end > p.start));
    }) : [];
    return {
      ...base, chair: face(chair), hours: lane.hours, visits: lane.visits.map((v) => ({ start: v.start, end: v.end })),
      gaps: [...lane.gaps.map((g) => ({ ...g, client: null as string | null })), ...spare.map(({ start, end, client }) => ({ start, end, client }))].filter((g) => g.end - 15 >= from).map((g) => ({ ...g, start: Math.max(g.start, Math.ceil(from / 5) * 5) })).sort((a, b) => a.start - b.start),
      waiting: list.filter((x) => chair.serviceIds.includes(x.service.id)).map(({ w, service, name }) => {
        const parts = partsOf([service]);
        const c = day.chairs[0];
        const starts = day.notBefore === null ? [] : startTimes(c.hours, c.busy, parts, s.salon.openDeveloping, day.notBefore).filter((t) => t >= w.fromMin && t + totalMin(parts) <= w.toMin);
        return { id: w.id, name: name || "A customer", service: service.name, minutes: totalMin(parts), from: w.fromMin, to: w.toMin, starts };
      }),
    };
  },
  async visit(s: Staff) {
    const db = await getDb();
    const [b] = await db.select().from(bookings).where(and(eq(bookings.ref, s.q.get("ref") ?? ""), eq(bookings.salonId, s.salon.id), s.stylistId ? eq(bookings.stylistId, s.stylistId) : undefined));
    return b ? card(s, b.clientId, b.id) : MISSING;
  },
  async clients(s: Staff) {
    const find = (s.q.get("q") ?? "").trim().toLowerCase();
    const rows = (await clientRows(s.salon, s.stylistId)).filter((c) => !find || [c.name, c.phone, c.email].some((x) => x.toLowerCase().includes(find)));
    const day = (d: Date | null) => d && toLocal(d, s.salon.timezone).date;
    return { total: rows.length, clients: rows.slice(0, 200).map((c) => ({ id: c.id, name: c.name, phone: c.phone, visits: c.visits, is: standing(c), last: day(c.last), next: day(c.next) })) };
  },
  async client(s: Staff) {
    const id = s.q.get("id") ?? "";
    if (!/^[0-9a-f-]{36}$/.test(id) || (s.stylistId && !(await satWith(await getDb(), id, s.stylistId)))) return MISSING;
    return card(s, id);
  },
  /** Start times for a new booking at the desk, or for moving one. */
  async times(s: Staff) {
    const { all } = await chairOf(s);
    const db = await getDb();
    const ref = s.q.get("ref");
    const [b] = ref ? await db.select().from(bookings).where(and(eq(bookings.ref, ref), eq(bookings.salonId, s.salon.id), s.stylistId ? eq(bookings.stylistId, s.stylistId) : undefined)) : [];
    if (ref && (!b || !isUpcoming(b))) return MISSING;
    const chosen = b ? [] : await picked(s.salon, ids(s.q));
    if (!b && !chosen.length) return MISSING;
    const parts = b ? b.parts : partsOf(chosen);
    const able = all.filter((c) => canDo(c, b ? b.serviceIds : chosen.map((x) => x.id)));
    return { parts, minutes: totalMin(parts), totalCents: b ? b.totalCents : chosen.reduce((n, x) => n + x.priceCents, 0), title: b?.title ?? "", ...(b && { was: { ...at(b.startsAt, s.salon.timezone), stylist: b.stylistId } }), ...(await choices(s.salon, able, parts, s.q.get("date"), { ignore: b?.id, desk: true })) };
  },
  async menu(s: Staff) {
    const { all } = await chairOf(s);
    return { chairs: all.map((c) => ({ ...face(c), serviceIds: c.serviceIds })), menu: (await loadServices(await getDb(), [s.salon.id])).filter((x) => all.some((c) => c.serviceIds.includes(x.id))).map((x) => ({ id: x.id, name: x.name, category: x.category, cents: x.priceCents, minutes: totalMin(partsOf([x])) })) };
  },
  async hours(s: Staff) {
    const { all, chair } = await chairOf(s);
    const now = nowIn(s.salon);
    if (!chair) return { chairs: [], chair: null, owner: !s.stylistId, today: now.date };
    const db = await getDb();
    const first = `${now.date.slice(0, 7)}-01`;
    const done = (await finished(s.salon, first)).filter((r) => r.booking.stylistId === chair.id);
    const tipCents = (await tipsSince(s.salon, first)).get(chair.id) ?? 0;
    const sum = done.reduce((n, r) => n + r.booking.totalCents, 0);
    const start = monday(now.date);
    const off = await db.select().from(chairTime).where(and(eq(chairTime.stylistId, chair.id), isNull(chairTime.bookingId), isNull(chairTime.waitlistId), gt(chairTime.endsAt, new Date()))).orderBy(chairTime.startsAt).limit(20);
    return {
      chairs: all.map(face), chair: { ...face(chair), serviceIds: chair.serviceIds, share: chair.commissionPct }, owner: !s.stylistId, today: now.date,
      visits: done.length, tipCents, soldCents: sum, payCents: Math.round((sum * chair.commissionPct) / 100),
      week: Array.from({ length: 7 }, (_, i) => { const date = addDays(start, i); return { date, weekday: weekday(date), hours: chair.hours[weekday(date)] ?? null }; }),
      off: off.map((o) => {
        const a = toLocal(o.startsAt, s.salon.timezone);
        const e = toLocal(o.endsAt, s.salon.timezone);
        const whole = a.min === 0 && e.min === 0;
        return { id: o.id, reason: o.reason, from: a.date, to: whole ? addDays(e.date, -1) : e.date, whole, start: a.min, end: e.min };
      }),
    };
  },
  /** What happened in the calendar lately: for an owner the whole salon, for a stylist their own chair. */
  async alerts(s: Staff) {
    const db = await getDb();
    const owners = await ownersOf(db, s.salon.id);
    if (!owners.length) return { items: [] };
    const news = await db.select({ key: outbox.dedupeKey, title: outbox.subject, body: outbox.body, link: outbox.link, at: outbox.createdAt }).from(outbox).where(and(inArray(outbox.email, owners), or(like(outbox.link, "%/panel/calendar%"), s.stylistId ? undefined : like(outbox.link, "%/panel/messages%")))).orderBy(desc(outbox.createdAt)).limit(120);
    const about = (key: string) => key.split(":")[1];
    const inChair = s.stylistId ? new Set((await db.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.salonId, s.salon.id), eq(bookings.stylistId, s.stylistId))).orderBy(desc(bookings.createdAt)).limit(500)).map((b) => b.id)) : null;
    // Two owners each get their own copy, so the same news is kept once.
    const once = new Map(news.filter((n) => !inChair || inChair.has(about(n.key))).map((n) => [n.key.split(":").slice(0, -1).join(":"), n]));
    return { items: [...once.values()].slice(0, 40).map((n) => ({ kind: n.key.split(":")[0], title: n.title, body: n.body.split("\n\n")[1] ?? "", path: n.link.replace(/^https?:\/\/[^/]+/, ""), at: n.at })) };
  },
  /** Everything an owner can change about the salon. */
  async setup(s: Staff) {
    if (s.stylistId) return MISSING;
    const db = await getDb();
    const { salon } = s;
    const [menu, team, logins, invites] = await Promise.all([
      loadServices(db, [salon.id]),
      loadChairs(db, [salon.id]),
      db.select({ id: memberships.stylistId, email: users.email }).from(memberships).innerJoin(users, eq(users.id, memberships.userId)).where(eq(memberships.salonId, salon.id)),
      db.select().from(stylistInvites).where(eq(stylistInvites.salonId, salon.id)),
    ]);
    return {
      salon: { ...place(salon), gallery: salon.gallery, status: salon.status },
      menu: menu.map((m) => ({ id: m.id, name: m.name, category: m.category, cents: m.priceCents, apply: m.applyMin, develop: m.developMin, finish: m.finishMin, does: team.filter((c) => c.serviceIds.includes(m.id)).map((c) => c.id) })),
      team: team.map((c) => ({ ...face(c), share: c.commissionPct, serviceIds: c.serviceIds, hours: c.hours, login: logins.find((l) => l.id === c.id)?.email ?? null, invited: invites.find((i) => i.stylistId === c.id)?.email ?? null })),
      groups: CATEGORIES.map((c) => ({ name: c.name, services: c.services })),
    };
  },
  async deposits(s: Staff) {
    if (s.stylistId) return MISSING;
    const online = paymentsOn();
    return { online, ready: online && (await checkStripe()), started: Boolean(s.salon.stripeAccount), rule: s.salon.depositRule, cents: s.salon.depositCents, countries: COUNTRIES.map(([code, name]) => ({ code, name })) };
  },
  /** The booking rules, so the app can flip one and send the rest back unchanged. */
  async rules(s: Staff) {
    if (s.stylistId) return MISSING;
    const { minNoticeMin, maxAheadDays, cancelHours, autoConfirm, offerWaitlist, openDeveloping, listed } = s.salon;
    return { minNoticeMin, maxAheadDays, cancelHours, autoConfirm, offerWaitlist, openDeveloping, listed };
  },
};

async function card(s: Staff, clientId: string, bookingId?: string) {
  const c = (await clientRows(s.salon, s.stylistId)).find((x) => x.id === clientId);
  const db = await getDb();
  const mine = await db.select({ b: bookings, stylist: stylists }).from(bookings).innerJoin(stylists, eq(stylists.id, bookings.stylistId)).where(and(eq(bookings.clientId, clientId), eq(bookings.salonId, s.salon.id), s.stylistId ? eq(bookings.stylistId, s.stylistId) : undefined, notInArray(bookings.status, ["unpaid"]))).orderBy(desc(bookings.startsAt)).limit(12);
  const now = nowIn(s.salon).date;
  const line = ({ b, stylist }: (typeof mine)[number]) => {
    const l = toLocal(b.startsAt, s.salon.timezone);
    return { ref: b.ref, title: b.title, status: b.status, note: b.note, date: l.date, start: l.min, end: l.min + totalMin(b.parts), totalCents: b.totalCents, stylist: stylist.name, started: b.startsAt <= new Date(), upcoming: isUpcoming(b), serviceIds: b.serviceIds };
  };
  const [one] = bookingId ? mine.filter((m) => m.b.id === bookingId) : mine.filter((m) => isUpcoming(m.b) || m.b.status === "arrived").slice(-1);
  // A cancelled visit can still be opened from a link, even when it was the only one this chair had.
  if (!c && !one) return MISSING;
  const [row] = c ? [c] : [{ id: clientId, name: "Client", phone: "", email: "", notes: "", userId: null, visits: 0, spent: 0, missed: 0 }];
  return { id: row.id, name: row.name, phone: row.phone, email: s.stylistId ? "" : row.email, notes: row.notes, visits: row.visits, missed: row.missed, canChat: !s.stylistId && Boolean(row.userId), ...(await hairOf(row.userId)), today: now, visit: one ? line(one) : null, history: mine.filter((m) => m !== one).map(line), firstVisit: row.visits === 0 };
}

export async function view(path: string[], user: User | null, q: URLSearchParams): Promise<unknown> {
  const [a, b, ...rest] = path;
  if (rest.length) return MISSING;
  if (a === "staff" && b && Object.hasOwn(staff, b)) {
    if (!user) return SIGN_IN;
    const mine = await mySalon(user.id);
    return mine ? staff[b as keyof typeof staff]({ user, salon: mine.salon, stylistId: mine.role === "owner" ? null : (mine.stylistId ?? "none"), q }) : MISSING;
  }
  if (b) return MISSING;
  if (Object.hasOwn(open, a)) return open[a as keyof typeof open]({ user, q });
  if (Object.hasOwn(signedIn, a)) return user ? signedIn[a as keyof typeof signedIn]({ user, q }) : SIGN_IN;
  return MISSING;
}
