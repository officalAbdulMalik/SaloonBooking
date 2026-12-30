import { randomUUID } from "node:crypto";
import type { Db } from "./index";
import * as t from "./schema";
import { busySpans, partsOf, totalMin } from "@/lib/availability";
import { addDays, toInstant, toLocal, weekday } from "@/lib/time";

/** Sample data for development and demos. People, salons and reviews are made up. */
type Hours = Record<number, [number, number]>;
const h = (a: number, b: number): [number, number] => [a * 60, b * 60];
const week: Hours = { 2: h(9, 18), 3: h(9, 18), 4: h(9, 20), 5: h(9, 20), 6: h(8, 17) };

// name, category, price, hands-on, developing, finish
type S = [string, string, number, number, number?, number?];
const CUT: S = ["Cut and finish", "Hair", 48, 45];
const RESTYLE: S = ["Restyle", "Hair", 66, 75];
const BLOW: S = ["Blow dry", "Hair", 32, 35];
const CURL: S = ["Curl cut", "Hair", 72, 90];
const UPDO: S = ["Event updo", "Hair", 80, 75];
const ROOT: S = ["Root colour", "Colour", 110, 45, 35, 40];
const BALAYAGE: S = ["Balayage", "Colour", 185, 60, 45, 60];
const GLOSS: S = ["Gloss", "Colour", 45, 10, 15, 15];
const FADE: S = ["Skin fade", "Barber", 34, 45];
const SCISSOR: S = ["Scissor cut", "Barber", 38, 45];
const BEARD: S = ["Beard trim", "Barber", 18, 20];
const BRAIDS: S = ["Long braids", "Hair", 190, 240];
const at = (s: S, price: number): S => [s[0], s[1], price, s[3], s[4], s[5]];

type St = { name: string; title: string; photo?: string; does: string[]; hours?: Hours; pct?: number };
type Sa = { slug: string; name: string; area: string; address: string; photo: string; about: string; services: S[]; stylists: St[]; status?: t.SalonStatus; back: number };

const SALONS: Sa[] = [
  {
    slug: "copper-and-comb", name: "Copper & Comb", area: "Canal Street", address: "18 Canal Street", photo: "/photos/salon-0.jpg", back: 56,
    about: "Step-free entrance. Quiet appointments on request. Colour clients need a patch test 48 hours before a first visit.",
    services: [CUT, RESTYLE, BLOW, CURL, UPDO, ROOT, BALAYAGE, GLOSS, FADE, SCISSOR, BEARD],
    stylists: [
      { name: "Ama Boateng", title: "Colour and curls", photo: "/photos/face-ama.jpg", does: ["Cut and finish", "Restyle", "Blow dry", "Curl cut", "Root colour", "Balayage", "Gloss", "Beard trim"], hours: { ...week, 2: h(9.5, 18.5), 3: h(9.5, 18.5), 4: h(9.5, 19), 5: h(11, 20), 6: h(8, 16) } },
      { name: "Leo Marsh", title: "Fades and short cuts", photo: "/photos/face-leo.jpg", does: ["Cut and finish", "Skin fade", "Scissor cut", "Beard trim"], hours: { ...week, 5: h(9, 18) }, pct: 42 },
      { name: "Priya Nair", title: "Bobs and updos", photo: "/photos/face-priya.jpg", does: ["Cut and finish", "Restyle", "Blow dry", "Event updo", "Gloss"], hours: { 3: h(10, 18), 4: h(9, 18.5), 5: h(12, 20), 6: h(8, 17) }, pct: 42 },
      { name: "Freya Lund", title: "Balayage", photo: "/photos/face-freya.jpg", does: ["Cut and finish", "Restyle", "Blow dry", "Root colour", "Balayage", "Gloss"], hours: { 2: h(9, 17), 4: h(9, 18.5), 5: h(9, 18), 6: h(8, 16) } },
    ],
  },
  {
    slug: "nine-chairs", name: "Nine Chairs", area: "Market Row", address: "4 Market Row", photo: "/photos/salon-1.jpg", back: 21, about: "Walk-ins welcome before noon.",
    services: [at(CUT, 42), FADE, SCISSOR, BEARD, at(ROOT, 98)],
    stylists: [
      { name: "Jo Bell", title: "Cuts and colour", does: ["Cut and finish", "Scissor cut", "Root colour"], hours: { ...week, 1: h(10, 18) } },
      { name: "Marcus Hale", title: "Barber", does: ["Skin fade", "Scissor cut", "Beard trim"], hours: { ...week, 1: h(9, 17) } },
    ],
  },
  {
    slug: "low-fade-club", name: "Low Fade Club", area: "Station Road", address: "61 Station Road", photo: "/photos/salon-2.jpg", back: 21, about: "Five chairs, loud music, good coffee.",
    services: [at(FADE, 30), at(SCISSOR, 34), at(BEARD, 16), at(CUT, 38)],
    stylists: [
      { name: "Sam Okoro", title: "Fades", does: ["Skin fade", "Scissor cut", "Beard trim", "Cut and finish"], hours: { ...week, 0: h(10, 16) } },
      { name: "Dee Ruiz", title: "Fades and beards", does: ["Skin fade", "Beard trim"], hours: { ...week, 1: h(10, 18) } },
    ],
  },
  {
    slug: "the-parting", name: "The Parting", area: "Abbey Lane", address: "9 Abbey Lane", photo: "/photos/salon-3.jpg", back: 21, about: "Bridal parties by arrangement.",
    services: [at(CUT, 55), at(BLOW, 38), at(UPDO, 95), BRAIDS, at(BALAYAGE, 210)],
    stylists: [
      { name: "Ines Rocha", title: "Braids and updos", photo: "/photos/face-ines.jpg", does: ["Long braids", "Event updo", "Blow dry"], hours: week },
      { name: "Kit Barlow", title: "Balayage", does: ["Cut and finish", "Blow dry", "Balayage"], hours: week },
    ],
  },
  {
    slug: "studio-marlow", name: "Studio Marlow", area: "Quay Side", address: "2 Quay Side", photo: "/photos/salon-4.jpg", back: 21, about: "Appointment only. Private room on request.",
    services: [at(CUT, 64), at(BLOW, 32), at(ROOT, 124), at(BALAYAGE, 225), at(CURL, 88)],
    stylists: [
      { name: "Hana Sato", title: "Colour", does: ["Cut and finish", "Blow dry", "Root colour", "Balayage"], hours: week },
      { name: "Theo Lang", title: "Curls", does: ["Cut and finish", "Blow dry", "Curl cut"], hours: week },
    ],
  },
  {
    slug: "gloss-room", name: "Gloss Room", area: "Mill Hill", address: "33 Mill Hill", photo: "/photos/salon-5.jpg", back: 21, about: "Nails, brows and skin under one roof.",
    services: [["Gel manicure", "Nails", 38, 60], ["Pedicure", "Nails", 44, 60], ["Brow lamination", "Brows and lashes", 42, 45], ["Lash lift", "Brows and lashes", 52, 60], ["Facial", "Skin", 60, 60]],
    stylists: [
      { name: "Lina Moreau", title: "Nails", does: ["Gel manicure", "Pedicure"], hours: week },
      { name: "Bex Tan", title: "Brows and skin", does: ["Brow lamination", "Lash lift", "Facial"], hours: week },
    ],
  },
  { slug: "fern-and-foil", name: "Fern & Foil", area: "Quay Side", address: "11 Quay Side", photo: "/photos/salon-3.jpg", back: 0, status: "waiting", about: "Colour studio with five chairs.", services: [CUT, ROOT, BALAYAGE], stylists: [{ name: "Fern Ellis", title: "Colour", does: ["Cut and finish", "Root colour", "Balayage"], hours: week }] },
  { slug: "blue-door-barbers", name: "Blue Door Barbers", area: "Mill Hill", address: "70 Mill Hill", photo: "/photos/salon-1.jpg", back: 0, status: "waiting", about: "Family barber.", services: [FADE, BEARD], stylists: [{ name: "Ray Dunn", title: "Barber", does: ["Skin fade", "Beard trim"], hours: week }] },
];

const CLIENTS = ["Noor Aziz", "Dan Price", "Tess Morgan", "Cleo Vance", "Omar Haddad", "Ada Lindqvist", "Wren Castillo", "Juno Silva", "Bea Okafor", "Rory Finch", "Sol Whitaker", "Kai Mercer", "Lena Fox", "Milo Grant", "Asha Dey", "Ivy Novak", "Eli Stone", "Nadia Khan", "Jude Park", "Rosa Diaz", "Finn Doyle", "Mei Lin", "Otis Reed", "Zara Malik"];
const PRAISE = ["Finished ten minutes early and the colour is exactly what we talked about.", "In the chair by two. Clean work, no small talk unless you want it.", "Listened properly and told me what wouldn’t suit me.", "Easy to move when my train was late.", "", ""];

export async function seed(db: Db, now = new Date()) {
  // Fixed sequence, so every fresh database looks the same.
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const oneOf = <T>(l: T[]) => l[Math.floor(rnd() * l.length)];
  const ref = (n: number) => `SB-${2000 + n}`;

  const hair: t.Hair = { type: "Straight, thick", lastColour: "Box dye, September", patchTest: "Due before first colour", allergies: "None noted", chair: "Happy with quiet" };
  const prefs = { reminders: true, waitlist: true, trim: true, offers: false };
  const [maya, ama, admin, leo] = await db
    .insert(t.users)
    .values([
      { email: "maya@example.com", name: "Maya Torres", phone: "555 0142", photo: "/photos/face-maya.jpg", area: "Canal Street", hair, prefs },
      { email: "ama@example.com", name: "Ama Boateng", photo: "/photos/face-ama.jpg", area: "Canal Street", prefs },
      { email: "admin@example.com", name: "Rana Karim", role: "admin", prefs },
      { email: "leo@example.com", name: "Leo Marsh", photo: "/photos/face-leo.jpg", area: "Canal Street", prefs },
    ])
    .returning();
  const people = await db
    .insert(t.users)
    .values(CLIENTS.map((name) => ({ name, email: `${name.toLowerCase().replace(/ /g, ".")}@example.com`, area: oneOf(SALONS).area, prefs, createdAt: new Date(now.getTime() - rnd() * 2e10) })))
    .returning();

  let n = 0;
  const allBookings: (typeof t.bookings.$inferInsert)[] = [];
  const allTime: (typeof t.chairTime.$inferInsert)[] = [];
  const allReviews: (typeof t.reviews.$inferInsert)[] = [];

  for (const sa of SALONS) {
    const [salon] = await db
      .insert(t.salons)
      .values({ slug: sa.slug, name: sa.name, area: sa.area, address: sa.address, about: sa.about, photo: sa.photo, status: sa.status ?? "live", categories: [...new Set(sa.services.map((x) => x[1]))], gallery: sa.slug === "gloss-room" ? [] : ["/photos/work-1.jpg", "/photos/work-2.jpg"], phone: "555 0100" })
      .returning();
    if (sa.slug === "copper-and-comb") await db.insert(t.memberships).values({ userId: ama.id, salonId: salon.id, role: "owner" });
    const services = await db
      .insert(t.services)
      .values(sa.services.map(([name, category, price, applyMin, developMin = 0, finishMin = 0], position) => ({ salonId: salon.id, name, category, priceCents: price * 100, applyMin, developMin, finishMin, position })))
      .returning();
    const chairs = await db
      .insert(t.stylists)
      .values(sa.stylists.map((x, position) => ({ salonId: salon.id, name: x.name, title: x.title, photo: x.photo, commissionPct: x.pct ?? 45, position })))
      .returning();
    if (sa.slug === "copper-and-comb") {
      await db.insert(t.memberships).values({ userId: leo.id, salonId: salon.id, role: "stylist", stylistId: chairs[1].id });
      const ago = (min: number) => new Date(now.getTime() - min * 60000);
      const [chat] = await db.insert(t.conversations).values({ salonId: salon.id, userId: maya.id, customerSeenAt: ago(95), salonSeenAt: ago(60), lastAt: ago(20) }).returning();
      await db.insert(t.chatMessages).values([
        { conversationId: chat.id, side: "customer", body: "Hi! I used a box dye about four months ago. Is that a problem for root colour?", createdAt: ago(120) },
        { conversationId: chat.id, side: "salon", body: "Not a problem, thanks for telling us. Ama will do a strand test first, so come five minutes early.", createdAt: ago(100) },
        { conversationId: chat.id, side: "customer", body: "Perfect. Is there parking nearby?", createdAt: ago(20) },
      ]);
    }
    await db.insert(t.stylistHours).values(chairs.flatMap((c, i) => Object.entries(sa.stylists[i].hours ?? week).map(([d, [a, b]]) => ({ stylistId: c.id, weekday: Number(d), startMin: a, endMin: b }))));
    await db.insert(t.stylistServices).values(chairs.flatMap((c, i) => services.filter((x) => sa.stylists[i].does.includes(x.name)).map((x) => ({ stylistId: c.id, serviceId: x.id }))));
    if (sa.status === "waiting") continue;

    const roster = await db
      .insert(t.clients)
      .values(people.filter(() => sa.back === 56 || rnd() < 0.6).map((p) => ({ salonId: salon.id, userId: p.id, name: p.name, email: p.email })))
      .returning();
    const [mayaHere] = sa.slug === "copper-and-comb" || sa.slug === "studio-marlow" || sa.slug === "low-fade-club" ? await db.insert(t.clients).values({ salonId: salon.id, userId: maya.id, name: maya.name, email: maya.email, phone: maya.phone }).returning() : [];

    const today = toLocal(now, salon.timezone).date;
    const add = (stylistId: string, picked: t.Service[], date: string, start: number, client: t.Client, extra: Partial<typeof t.bookings.$inferInsert> = {}) => {
      const parts = partsOf(picked);
      const id = randomUUID();
      const startsAt = toInstant(date, start, salon.timezone);
      const endsAt = toInstant(date, start + totalMin(parts), salon.timezone);
      const past = endsAt < now;
      const roll = rnd();
      const status = extra.status ?? (past ? (roll < 0.03 ? "no_show" : roll < 0.07 ? "cancelled" : "done") : startsAt < now ? "arrived" : "confirmed");
      const total = picked.reduce((x, p) => x + p.priceCents, 0);
      allBookings.push({
        id, ref: ref(++n), salonId: salon.id, stylistId, clientId: client.id, userId: client.userId, status, startsAt, endsAt, parts,
        title: picked.map((p, i) => (i ? p.name.toLowerCase() : p.name)).join(" and "),
        serviceIds: picked.map((p) => p.id), lines: picked.map((p) => ({ name: p.name, cents: p.priceCents })), totalCents: total,
        depositCents: totalMin(parts) > 90 ? 3000 : 0, source: oneOf(["search", "search", "link", "link", "desk", "waitlist"]),
        createdAt: new Date(startsAt.getTime() - rnd() * 12 * 864e5), lateCancel: status === "cancelled" && rnd() < 0.5, ...extra,
      });
      if (status !== "cancelled")
        for (const b of busySpans(parts, start, true)) allTime.push({ stylistId, bookingId: id, startsAt: toInstant(date, b.start, salon.timezone), endsAt: toInstant(date, b.end, salon.timezone) });
      if (status === "done" && client.userId && client.userId !== maya.id && rnd() < 0.35)
        allReviews.push({ bookingId: id, salonId: salon.id, userId: client.userId, rating: rnd() < 0.75 ? 5 : rnd() < 0.8 ? 4 : 3, body: oneOf(PRAISE), tags: ["On time"], createdAt: new Date(Math.min(endsAt.getTime() + 864e5, now.getTime())) });
    };

    let mayaDay = "";
    if (sa.slug === "copper-and-comb") {
      mayaDay = addDays(today, 2);
      while (![2, 4, 5].includes(weekday(mayaDay)) || mayaDay.endsWith("-01-01")) mayaDay = addDays(mayaDay, 1);
    }
    for (let d = -sa.back; d <= 21; d++) {
      const date = addDays(today, d);
      for (const [i, c] of chairs.entries()) {
        const span = (sa.stylists[i].hours ?? week)[weekday(date)];
        if (!span) continue;
        const does = services.filter((x) => sa.stylists[i].does.includes(x.name));
        const reserved = date === mayaDay && i === 0;
        // Busy in the past, thinning out the further ahead you look.
        const chance = d <= 0 ? 0.78 : Math.max(0.12, 0.62 - d * 0.03);
        let at = span[0];
        while (at < span[1]) {
          if (rnd() > chance) {
            at += oneOf([30, 45, 60, 75]);
            continue;
          }
          const svc = oneOf(does);
          const len = totalMin(partsOf([svc]));
          if (at + len > span[1]) break;
          if (reserved && at < 990 && at + len > 780) {
            at = 990;
            continue;
          }
          add(c.id, [svc], date, at, oneOf(roster));
          at += len + (rnd() < 0.3 ? 15 : 0);
          at = Math.ceil(at / 15) * 15;
        }
      }
    }
    if (mayaDay && mayaHere) {
      const by = (name: string) => services.find((x) => x.name === name)!;
      add(chairs[0].id, [by("Root colour"), by("Cut and finish")], mayaDay, 780, mayaHere, { status: "confirmed", source: "search", note: "Box dye about four months ago." });
    } else if (mayaHere) {
      // Earlier visits, booked before the sample history starts so they never collide with it.
      let date = addDays(today, sa.slug === "studio-marlow" ? -27 : -40);
      while (!(sa.stylists[0].hours ?? week)[weekday(date)]) date = addDays(date, -1);
      add(chairs[0].id, [services.find((x) => x.name === (sa.slug === "studio-marlow" ? "Blow dry" : "Skin fade"))!], date, 660, mayaHere, { status: "done", source: "search" });
    }
  }

  const chunk = async <T>(rows: T[], put: (part: T[]) => PromiseLike<unknown>) => {
    for (let i = 0; i < rows.length; i += 400) await put(rows.slice(i, i + 400));
  };
  await chunk(allBookings, (r) => db.insert(t.bookings).values(r));
  await chunk(allTime, (r) => db.insert(t.chairTime).values(r));
  for (const [i, why] of ["They say this person never came in.", "Names a member of staff and comments on their looks."].entries()) {
    const r = allReviews.filter((x) => x.body)[i * 7 + 3];
    if (r) Object.assign(r, { status: "reported", rating: i + 1, body: "Sample review a salon has reported.", reportReason: why });
  }
  await chunk(allReviews, (r) => db.insert(t.reviews).values(r));

  const gloss = await db.query.salons.findFirst({ where: (x, { eq }) => eq(x.slug, "gloss-room") });
  const gel = gloss && (await db.query.services.findFirst({ where: (x, { and, eq }) => and(eq(x.salonId, gloss.id), eq(x.name, "Gel manicure")) }));
  if (gloss && gel) {
    let day = addDays(toLocal(now, gloss.timezone).date, 1);
    while (!week[weekday(day)]) day = addDays(day, 1);
    await db.insert(t.waitlist).values({ salonId: gloss.id, userId: maya.id, serviceId: gel.id, day, fromMin: 720, toMin: 840 });
  }
  await db.insert(t.saved).values([
    ...["copper-and-comb", "studio-marlow", "the-parting"].map((key) => ({ userId: maya.id, kind: "salon" as const, key })),
    ...["bob", "waves", "curls", "bun"].map((key) => ({ userId: maya.id, kind: "look" as const, key })),
  ]);
  return { bookings: allBookings.length, admin: admin.email };
}
