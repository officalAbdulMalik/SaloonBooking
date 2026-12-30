import { expect, test, type Page } from "@playwright/test";
import { demo, fresh, lastDay, mailed, signIn } from "./people";

test("a deposit is taken, kept with the booking, and sent back on a free cancellation @phone", async ({ browser }) => {
  // Only the first of the two runs finds the salon unconnected.
  const owner = await (await browser.newContext()).newPage();
  await demo(owner, /^Ama/);
  await owner.goto("/panel/settings");
  const connect = owner.getByRole("button", { name: /Connect with Stripe|Carry on with Stripe/ });
  const amount = owner.getByLabel("Amount, $");
  await expect(connect.or(amount)).toBeVisible();
  if (await connect.isVisible()) await connect.click();
  await expect(amount).toHaveValue("30");

  const page = await (await browser.newContext()).newPage();
  const book = async () => {
    await page.goto("/salons/copper-and-comb");
    await page.getByRole("link", { name: "Book Root colour" }).click();
    await lastDay(page);
    await page.getByRole("group", { name: /Start times/ }).last().getByRole("button").first().click();
    await page.getByRole("button", { name: "Continue" }).click();
  };
  await book();
  await signIn(page, fresh("payer"));
  await expect(page.getByText("$30 deposit now,")).toBeVisible();
  await page.getByLabel("Full name").fill("Penny Payer");
  await page.getByRole("button", { name: "Pay $30 and book" }).click();
  await expect(page.getByText("Total $30")).toBeVisible();

  // Walking away leaves the time held, with a way back to paying.
  await page.goto("/bookings");
  await page.getByRole("link", { name: "Pay $30" }).click();
  await page.getByRole("button", { name: "Pay now" }).click();
  await expect(page.getByText(/Booked, reference SB-/)).toBeVisible();
  await expect(page.getByText("$30 deposit paid")).toBeVisible();
  await expect(page.getByText("$80 at the salon")).toBeVisible();

  const url = page.url().split("?")[0];
  let said = "";
  page.on("dialog", (d) => { said = d.message(); return d.accept(); });
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await page.waitForURL("**/bookings");
  expect(said).toContain("Your $30 deposit goes back to your card");
  await expect(async () => { await page.goto(url); await expect(page.getByText("$30 deposit sent back")).toBeVisible({ timeout: 500 }); }).toPass();

  // Giving up before paying opens the time again.
  await book();
  await page.getByRole("button", { name: "Pay $30 and book" }).click();
  await expect(page.getByText("Total $30")).toBeVisible();
  await page.goto("/bookings");
  await page.getByRole("button", { name: "Let it go" }).click();
  await page.waitForURL("**/book?**");
  await page.goto("/bookings");
  await expect(page.getByText("Pay the deposit")).toHaveCount(0);
});

test("a customer and a salon write to each other", async ({ browser }) => {
  const [customer, owner] = await Promise.all([1, 2].map(async () => (await browser.newContext()).newPage()));
  await customer.goto("/sign-in");
  await signIn(customer, fresh("chatty"));
  await customer.waitForURL("**/find");
  await customer.goto("/you");
  await customer.getByLabel("Name", { exact: true }).fill("Chatty Test");
  await customer.getByRole("button", { name: "Save details" }).click();
  await expect(customer.getByText("Saved.", { exact: true })).toBeVisible();
  await customer.goto("/salons/copper-and-comb");
  await customer.getByRole("button", { name: "Message", exact: true }).click();
  await customer.getByLabel("Your message").fill("Do you do <b>fringes</b>?");
  await customer.keyboard.press("Enter");
  await expect(customer.getByText("Do you do <b>fringes</b>?")).toBeVisible();
  await expect(customer.getByLabel("Your message")).toHaveValue("");

  await demo(owner, /^Ama/);
  await owner.getByRole("link", { name: /^Messages \d+ new/ }).click();
  await owner.getByRole("link", { name: /Chatty Test/ }).click();
  await owner.getByLabel("Your message").fill("We do. Fifteen minutes.");
  await owner.getByRole("button", { name: "Send" }).click();
  // Arrives without reloading.
  await expect(customer.getByText("We do. Fifteen minutes.")).toBeVisible({ timeout: 12_000 });

  // Nobody else can open it.
  const other = await (await browser.newContext()).newPage();
  await demo(other, /^Maya/);
  await other.goto(customer.url());
  await expect(other.getByText("fringes")).toHaveCount(0);
});

test("a stylist’s login shows their own chair and nothing else", async ({ page }) => {
  await demo(page, /^Leo/);
  const nav = page.getByRole("navigation", { name: "Salon" });
  await expect(nav.getByRole("link")).toHaveText(["Today", "Calendar", "New booking", "Block time"]);
  await page.goto("/panel/block");
  await expect(page.getByLabel("Chair").getByRole("option")).toHaveText(["Leo Marsh"]);
  for (const path of ["clients", "messages", "services", "team", "reports", "settings", "reports/download"]) {
    await page.goto(`/panel/${path}`);
    await expect(page).toHaveURL(/\/panel$/);
  }
  // Swapping in a colleague’s chair is refused by the server.
  await page.goto("/panel/block?date=2027-03-02");
  await page.getByLabel("Chair").evaluate((s: HTMLSelectElement) => { s.options[0].value = "00000000-0000-4000-8000-000000000000"; });
  await page.getByRole("button", { name: "Block it" }).click();
  await expect(page.getByText("You can only change your own chair.")).toBeVisible();
});

test("an owner invites a stylist, who joins, and can end their login", async ({ browser }) => {
  const [owner, stylist] = await Promise.all([1, 2].map(async () => (await browser.newContext()).newPage()));
  const email = fresh("priya");
  await demo(owner, /^Ama/);
  await owner.goto("/panel/team");
  await owner.getByRole("link", { name: /^Priya Nair/ }).click();
  await owner.getByLabel("Their email").fill(email);
  await owner.getByRole("button", { name: "Send invitation" }).click();
  await expect(owner.getByText(`They join by signing in with ${email}`)).toBeVisible();

  await stylist.goto("/sign-in?next=/invite");
  await signIn(stylist, email);
  await stylist.getByRole("button", { name: "Join the team" }).click();
  await stylist.waitForURL("**/panel");
  await expect(stylist.getByRole("link", { name: "Block time" }).first()).toBeVisible();

  await owner.reload();
  owner.on("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: "End login" }).click();
  await expect(owner.getByRole("button", { name: "Send invitation" })).toBeVisible();
  await stylist.goto("/panel/calendar");
  await expect(stylist).toHaveURL(/list-your-salon/);
});

test("an owner adds and removes a photo", async ({ page }) => {
  await demo(page, /^Ama/);
  await page.goto("/panel/settings");
  const photos = page.getByRole("img", { name: /^Gallery photo/ });
  await expect(photos.first()).toBeVisible();
  const before = await photos.count();
  await page.getByLabel("Add to gallery").setInputFiles({ name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") });
  await expect(page.getByText("We couldn’t read that photo.")).toBeVisible();
  await page.getByLabel("Add to gallery").setInputFiles("public/photos/work-1.jpg");
  await expect(photos).toHaveCount(before + 1);
  const src = decodeURIComponent((await photos.last().getAttribute("src"))!).match(/\/media\/[\w-]+/)![0];
  const file = await page.request.get(src);
  expect(file.headers()["content-type"]).toBe("image/jpeg");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: `Remove gallery photo ${before + 1}` }).click();
  await expect(photos).toHaveCount(before);
  expect((await page.request.get(src)).status()).toBe(404);
});

test("an address must be confirmed, and a password can be reset", async ({ page }) => {
  const email = fresh("Pat").toLowerCase();
  await page.goto("/sign-in?next=/you");
  await page.getByRole("button", { name: "New here? Create an account" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("first password 1");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("button", { name: "I’ve opened the link" }).click();
  await expect(page.getByText("Not confirmed yet.")).toBeVisible();

  await page.goto("/sign-in?next=/you");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByText(`If there’s an account for ${email}`)).toBeVisible();
  await page.request.get(`${await mailed(page, email)}&newPassword=second+password+2`);
  const go = async (password: string) => { await page.getByLabel("Password").fill(password); await page.getByRole("button", { name: "Sign in", exact: true }).click(); };
  await go("first password 1");
  await expect(page.getByText(/password don’t match/)).toBeVisible();
  await go("second password 2");
  await page.waitForURL("**/you");
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/you");
  await expect(page).toHaveURL(/sign-in/);
});

test("a person deletes their account, and only with their own sign-in", async ({ page, request }) => {
  const email = fresh("gone").toLowerCase();
  await page.goto("/sign-in?next=/you");
  await signIn(page, email);
  await page.waitForURL("**/you");
  // Being signed in isn't enough, and neither is somebody else's sign-in.
  const lookup = async (who: string) => (await (await request.post("http://127.0.0.1:3213/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo", { data: { email: who, password: "correct horse 1", returnSecureToken: true } })).json()).idToken as string | undefined;
  const { token } = await (await request.post("/api/mobile/session", { data: { idToken: await lookup(email) } })).json();
  const { token: maya } = await (await request.post("/api/mobile/session", { data: { demo: "maya@example.com" } })).json();
  const ask = async (session: string, proof: string) => (await request.post("/api/mobile/act/delete-account", { headers: { Authorization: `Bearer ${session}` }, multipart: { token: proof } })).json();
  expect((await ask(token, "")).error).toBeTruthy();
  expect((await ask(maya, (await lookup(email))!)).error).toContain("different account");

  await page.getByRole("link", { name: "Delete your account" }).click();
  await page.getByLabel("Your password").fill("wrong password");
  await page.getByRole("button", { name: "Delete it for good" }).click();
  await expect(page.getByText(/password don’t match/)).toBeVisible();
  await page.getByLabel("Your password").fill("correct horse 1");
  await page.getByRole("button", { name: "Delete it for good" }).click();
  await expect(page.getByRole("heading", { name: "Your account is deleted" })).toBeVisible();
  expect(await lookup(email)).toBeUndefined();
  expect((await request.get("/api/mobile/me", { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(401);
});

test("Google sign-in opens a window and comes back signed in", async ({ page }) => {
  // Firebase loads part of its pop-up from Google, so this one needs the internet.
  const reached = await fetch("https://apis.google.com/js/api.js", { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
  test.skip(!reached, "apis.google.com can’t be reached from here");
  await page.goto("/sign-in?next=/you");
  const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByRole("button", { name: "Continue with Google" }).click()]);
  await popup.getByText("Add new account").click();
  await popup.locator("#email-input").fill(fresh("greta"));
  await popup.locator("#display-name-input").fill("Greta Google");
  await popup.getByRole("button", { name: /Sign in with/ }).click();
  await page.waitForURL("**/you");
  await expect(page.getByRole("heading", { name: "Greta Google" })).toBeVisible();
});

test("prices and company details come from the admin settings", async ({ page }: { page: Page }) => {
  await page.goto("/terms");
  await expect(page.getByText("This is a draft.")).toBeVisible();
  await demo(page, /^Rana/);
  await page.goto("/admin/settings");
  await page.getByLabel("Solo plan, $ a month").fill("19");
  await page.getByLabel("Company name").fill("Test Company");
  await page.getByLabel("Company address").fill("1 Test Street");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await page.goto("/for-salons");
  await expect(page.getByText("$19 a month")).toBeVisible();
  await expect(page.getByText("Ask us for a price")).toBeVisible();
  await page.goto("/privacy");
  await expect(page.getByText("Test Company, 1 Test Street")).toBeVisible();
  await expect(page.getByText("This is a draft.")).toHaveCount(0);
});
