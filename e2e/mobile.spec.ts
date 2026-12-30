import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { demo } from "./people";

type Form = Record<string, string | { name: string; mimeType: string; buffer: Buffer }>;
const picture = () => ({ name: "photo.jpg", mimeType: "image/jpeg", buffer: readFileSync("public/photos/work-1.jpg") });

/** Talks to the server the way the phone app does: a session in a header, never a cookie. */
async function app(request: APIRequestContext, email?: string) {
  let token = "";
  if (email) {
    const res = await request.post("/api/mobile/session", { data: { demo: email } });
    token = (await res.json()).token;
    expect(token).toBeTruthy();
  }
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  return {
    token,
    get: async (path: string) => { const r = await request.get(`/api/mobile/${path}`, { headers }); return { status: r.status(), body: await r.json() }; },
    act: async (name: string, form: Form) => { const r = await request.post(`/api/mobile/act/${name}`, { headers, multipart: form }); return { status: r.status(), body: await r.json() }; },
  };
}
type Day = { date: string; chairs: { id: string; starts: number[] }[] };

test("the phone app books, moves and cancels a visit", async ({ request }) => {
  const maya = await app(request, "maya@example.com");
  const { menu } = (await maya.get("salon?slug=nine-chairs")).body;
  const cut = menu.find((s: { name: string }) => s.name === "Cut and finish").id;
  const times = (await maya.get(`times?slug=nine-chairs&services=${cut}`)).body;
  const day = (times.days as Day[]).findLast((d) => d.chairs.some((c) => c.starts.length > 2))!;
  const chair = day.chairs.find((c) => c.starts.length > 2)!;
  const visit = { salon: "nine-chairs", services: cut, stylist: chair.id, date: day.date, start: String(chair.starts[0]), name: "Maya Torres", phone: "", note: "" };
  const made = await maya.act("book", visit);
  expect(made.body.to).toMatch(/^\/bookings\/SB-\w+\?new=1$/);
  expect((await maya.act("book", visit)).body.error).toContain("just took that time");

  const ref = made.body.to.split("/")[2].split("?")[0];
  const choice = (await maya.get(`move?ref=${ref}`)).body;
  const other = (choice.days as Day[]).flatMap((d) => d.chairs[0].starts.map((start) => ({ date: d.date, start }))).find((x) => x.date !== day.date)!;
  expect((await maya.act("move", { ref, date: other.date, start: String(other.start) })).status).toBe(200);
  expect((await maya.get(`booking?ref=${ref}`)).body).toMatchObject({ date: other.date, start: other.start, status: "confirmed" });
  expect((await maya.get("alerts")).body.items.some((i: { title: string }) => i.title.startsWith("Your visit is now"))).toBe(true);
  expect((await maya.act("cancel", { ref })).body.to).toBe("/bookings");
  expect((await maya.get(`booking?ref=${ref}`)).body.status).toBe("cancelled");
});

test("the phone app shows people only what is theirs", async ({ request, page }) => {
  const nobody = await app(request);
  expect((await nobody.get("home")).status).toBe(200);
  for (const path of ["me", "bookings", "chats", "staff/day"]) expect((await nobody.get(path)).status).toBe(401);
  expect((await nobody.act("save", { kind: "look", key: "bob" })).status).toBe(401);

  const maya = await app(request, "maya@example.com");
  const theirs = (await maya.get("bookings")).body.live.find((v: { title: string }) => v.title === "Root colour and cut and finish");
  for (const path of ["staff/day", "staff/clients", "chats?side=salon"]) expect((await maya.get(path)).status).toBe(404);

  // Leo works in another chair at that salon, so Maya's visit and notes stay out of reach.
  const leo = await app(request, "leo@example.com");
  expect((await leo.get("staff/day")).body.chairs).toHaveLength(1);
  expect((await leo.get(`staff/visit?ref=${theirs.ref}`)).status).toBe(404);
  expect((await leo.get("chats?side=salon")).status).toBe(404);
  const ama = await app(request, "ama@example.com");
  const card = (await ama.get(`staff/visit?ref=${theirs.ref}`)).body;
  expect(card).toMatchObject({ name: "Maya Torres", hair: { type: "Straight, thick" } });
  expect((await leo.get(`staff/client?id=${card.id}`)).status).toBe(404);
  expect((await leo.act("staff-notes", { id: card.id, notes: "x" })).body.error).toContain("your own chair");
  expect((await leo.act("staff-rules", { minNoticeMin: "0", maxAheadDays: "56", cancelHours: "0" })).body.to).toBe("/panel");
  expect((await ama.act("staff-notes", { id: card.id, notes: "7N and 20 vol" })).body.ok).toBeTruthy();

  // A signed-in browser gives no power here without the header.
  await demo(page, /^Maya/);
  expect((await page.request.post("/api/mobile/act/cancel", { multipart: { ref: theirs.ref } })).status()).toBe(401);
});

test("a website sign-in carries over to the phone app once, and only to the app that asked", async ({ page }) => {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  await demo(page, /^Maya/);
  const code = async () => {
    const res = await page.request.post("/app-sign-in/code", { form: { challenge }, maxRedirects: 0 });
    return res.headers().location.match(/^saloonbooking:\/\/signed-in\?code=(.+)$/)![1];
  };
  await page.goto(`/app-sign-in?challenge=${challenge}`);
  await expect(page.getByRole("button", { name: "Continue as Maya" })).toBeVisible();
  const swap = async (data: object) => (await page.request.post("/api/mobile/session", { data })).json();
  expect((await swap({ code: await code(), verifier: randomBytes(32).toString("base64url") })).error).toBeTruthy();
  const good = { code: await code(), verifier };
  expect((await swap(good)).token).toBeTruthy();
  expect((await swap(good)).error).toBeTruthy();
});

test("an owner offers a gap to somebody waiting, and they take it in the app", async ({ request }) => {
  const [ama, maya] = [await app(request, "ama@example.com"), await app(request, "maya@example.com")];
  const { menu } = (await maya.get("salon?slug=copper-and-comb")).body;
  const service = menu.find((s: { name: string }) => s.name === "Beard trim").id;
  const { days } = (await maya.get(`times?slug=copper-and-comb&services=${service}`)).body as { days: Day[] };
  let done = false;
  for (const d of days.toReversed()) {
    await maya.act("waitlist-join", { salon: "copper-and-comb", service, date: d.date, from: "540", to: "1200" });
    const chair = d.chairs.find((c) => c.starts.length);
    if (!chair) continue;
    const gaps = (await ama.get(`staff/gaps?date=${d.date}&chair=${chair.id}`)).body;
    const w = gaps.waiting.find((x: { service: string }) => x.service === "Beard trim");
    expect((await ama.act("staff-offer", { id: w.id, stylist: chair.id, start: String(w.starts[0]) })).body.ok).toContain("Offered");
    const [offer] = (await maya.get("alerts")).body.offers;
    expect(offer).toMatchObject({ date: d.date, offer: { start: w.starts[0] } });
    expect((await maya.act("waitlist-answer", { id: offer.id, take: "yes" })).body.to).toMatch(/^\/bookings\/SB-/);
    done = true;
    break;
  }
  expect(done).toBe(true);
});

test("in the app a visit is paid in full, finished, tipped and reviewed with a photo", async ({ request }) => {
  const [ama, maya] = [await app(request, "ama@example.com"), await app(request, "maya@example.com")];
  await ama.act("staff-stripe", { country: "us" });
  await expect(async () => expect((await ama.get("staff/deposits")).body).toMatchObject({ online: true, ready: true })).toPass();

  const { menu } = (await maya.get("salon?slug=copper-and-comb")).body;
  const service = menu.find((s: { name: string }) => s.name === "Root colour").id;
  const book = async (skip: number) => {
    const { days, totalCents } = (await maya.get(`times?slug=copper-and-comb&services=${service}`)).body as { days: Day[]; totalCents: number };
    const day = days.filter((d) => d.chairs.some((c) => c.starts.length)).at(-1 - skip)!;
    const chair = day.chairs.find((c) => c.starts.length)!;
    const page = (await maya.act("book", { salon: "copper-and-comb", services: service, stylist: chair.id, date: day.date, start: String(chair.starts[0]), name: "Maya Torres", phone: "", note: "", pay: "all" })).body.to;
    expect(await (await request.get(page)).text()).toContain(`Total $${totalCents / 100}`);
    expect((await request.post(page)).url()).toContain("/app-paid");
    const paid = (await maya.get("payments")).body.visits.find((v: { date: string; stylist: { id: string }; start: number }) => v.date === day.date && v.stylist.id === chair.id && v.start === chair.starts[0]);
    expect(paid).toMatchObject({ status: "confirmed", totalCents, deposit: { held: totalCents, back: 0, keep: 3000 } });
    return { ref: paid.ref as string, totalCents };
  };

  // Cancelling in time sends all of it back, not only the deposit.
  const first = await book(1);
  await maya.act("cancel", { ref: first.ref });
  await expect(async () => expect((await maya.get(`booking?ref=${first.ref}`)).body.deposit).toMatchObject({ held: 0, back: first.totalCents })).toPass();

  const { ref } = await book(0);
  expect((await maya.act("tip", { ref, tip: "5" })).body.error).toBeTruthy(); // not until it's finished
  expect((await ama.act("staff-visit", { ref, to: "done" })).body.ok).toBeTruthy();
  expect((await maya.act("review", { ref, rating: "5", body: "Glowing.", tip: "other", tipOther: "900" })).body.error).toContain("between $1 and $200");
  const tip = (await maya.act("review", { ref, rating: "5", body: "Glowing.", tip: "other", tipOther: "7.50", photo: picture() })).body.to;
  expect(await (await request.get(tip)).text()).toContain("Total $7.5");
  await request.post(tip);
  // Nothing has told the site yet, so opening Payments has to ask.
  expect((await maya.get("payments")).body.visits.find((v: { ref: string }) => v.ref === ref).tipCents).toBe(750);
  expect((await maya.get(`booking?ref=${ref}`)).body).toMatchObject({ reviewed: true, tipCents: 750, canTip: false });
  expect((await maya.act("tip", { ref, tip: "3" })).body.error).toBeTruthy();
  const review = (await maya.get("salon?slug=copper-and-comb")).body.reviews.find((r: { body: string }) => r.body === "Glowing.");
  expect((await request.get(review.photo)).headers()["content-type"]).toBe("image/jpeg");
});

test("photos in an app chat reach the other side and nobody else", async ({ request }) => {
  const [ama, maya, leo] = [await app(request, "ama@example.com"), await app(request, "maya@example.com"), await app(request, "leo@example.com")];
  const id = (await maya.act("chat-open", { salon: "copper-and-comb" })).body.to.split("/").pop();
  expect((await maya.act("chat-send", { id, body: "", photo: { name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("no") } })).body.error).toBeTruthy();
  expect((await maya.act("chat-send", { id, body: "", photo: picture() })).status).toBe(200);
  const last = (await ama.get(`chat?id=${id}&side=salon`)).body.messages.at(-1);
  expect(last).toMatchObject({ mine: false, body: "" });
  expect((await request.get(last.photo)).headers()["content-type"]).toBe("image/jpeg");
  expect((await leo.get(`chat?id=${id}&side=salon`)).status).toBe(404);
});

test("an owner runs the salon from the app, and a stylist can’t", async ({ request }) => {
  const [ama, leo] = [await app(request, "ama@example.com"), await app(request, "leo@example.com")];
  const before = (await ama.get("staff/setup")).body;
  const name = `Fringe ${Date.now()}`;
  const service = { id: "", name, category: "Hair", price: "12.50", apply: "15", develop: "0", finish: "0", does: before.team[0].id };
  for (const path of ["staff/setup", "staff/deposits", "staff/rules"]) expect((await leo.get(path)).status, path).toBe(404);
  const denied: [string, Form][] = [["staff-service", service], ["staff-page", { name: "Leo’s", address: "1", area: "", phone: "", about: "" }], ["staff-deposit", { depositRule: "all", amount: "5" }], ["staff-remove", { id: before.team[0].id }], ["staff-service-remove", { id: before.menu[0].id }], ["staff-photo", { spot: "cover", photo: picture() }], ["staff-login-end", { id: before.team[1].id }]];
  for (const [act, form] of denied) expect((await leo.act(act, form)).body.ok, act).toBeFalsy();
  expect((await ama.get("staff/setup")).body).toEqual(before);

  expect((await ama.act("staff-service", { ...service, price: "x" })).body.error).toBeTruthy();
  expect((await ama.act("staff-service", service)).status).toBe(200);
  const made = (await ama.get("staff/setup")).body.menu.find((m: { name: string }) => m.name === name);
  expect(made).toMatchObject({ cents: 1250, apply: 15, does: [before.team[0].id] });
  const sold = async () => (await app(request)).get("salon?slug=copper-and-comb").then((r) => r.body.menu.some((m: { name: string }) => m.name === name));
  expect(await sold()).toBe(true);
  expect((await ama.act("staff-service-remove", { id: made.id })).status).toBe(200);
  expect(await sold()).toBe(false);

  const person = { id: "", name: `New ${Date.now()}`, title: "Nails", share: "40", on1: "on", from1: "09:00", to1: "17:00" };
  expect((await ama.act("staff-hours", person)).status).toBe(200);
  const joined = (await ama.get("staff/setup")).body.team.find((t: { name: string }) => t.name === person.name);
  expect(joined).toMatchObject({ title: "Nails", share: 40, hours: { 1: { start: 540, end: 1020 } } });
  expect((await ama.act("staff-photo", { spot: joined.id, photo: picture() })).status).toBe(200);
  expect((await ama.get("staff/setup")).body.team.find((t: { id: string }) => t.id === joined.id).photo).toMatch(/^\/media\//);
  expect((await ama.act("staff-remove", { id: joined.id })).status).toBe(200);
});
