import { createHash, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { demo } from "./people";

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
    act: async (name: string, form: Record<string, string>) => { const r = await request.post(`/api/mobile/act/${name}`, { headers, multipart: form }); return { status: r.status(), body: await r.json() }; },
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
