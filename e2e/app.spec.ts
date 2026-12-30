import { expect, test, type Page } from "@playwright/test";

/** Signs in the way a person does, reading the code that demo mode shows on screen. */
async function signIn(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send my code" }).click();
  const code = await page.getByTestId("demo-code").textContent();
  await page.getByLabel("Your code").fill(code!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
const fresh = (who: string) => `${who}.${Date.now()}${Math.floor(Math.random() * 1e4)}@example.com`;
const demo = async (page: Page, who: RegExp) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: who }).click();
  await page.waitForURL((u) => !u.pathname.includes("sign-in"));
};
/** Opens the last day on the strip, which has the most room. */
const lastDay = (page: Page) => page.getByRole("button", { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+$/ }).last().click();

test("a new customer finds a salon, books, moves and cancels @phone", async ({ page }) => {
  await page.goto("/salons/copper-and-comb");
  await page.getByRole("link", { name: "Book Cut and finish" }).click();
  await lastDay(page);
  const times = page.getByRole("group", { name: "Start times with Leo Marsh" });
  const time = (await times.getByRole("button").first().textContent())!;
  await times.getByRole("button").first().click();
  await page.getByRole("button", { name: "Continue" }).click();
  await signIn(page, fresh("noor"));

  await expect(page.getByRole("heading", { name: "Check it and book" })).toBeVisible();
  await expect(page.getByText(`${time} to`)).toBeVisible();
  await expect(page.getByText("Nothing is taken now.")).toBeVisible();
  await page.getByLabel("Full name").fill("Noor Test");
  await page.getByRole("button", { name: "Book it" }).click();
  await expect(page.getByText(/Booked, reference SB-/)).toBeVisible();

  // The calendar file is for the person who booked.
  const ref = page.url().match(/SB-\w+/)![0];
  const file = await page.request.get(`/bookings/${ref}/calendar`);
  expect(await file.text()).toContain("SUMMARY:Cut and finish at Copper & Comb");

  const move = page.getByRole("form", { name: "Move this booking" });
  await move.getByRole("button", { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+$/ }).last().click();
  await move.getByRole("group").getByRole("button").nth(3).click();
  await move.getByRole("button", { name: /^Move to/ }).click();
  await page.waitForURL(`**/bookings/${ref}`);

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await page.waitForURL("**/bookings");
  await expect(page.getByText("Cut and finish with Leo, cancelled")).toBeVisible();
});

test("two people can’t take the same time", async ({ browser }) => {
  const pages = await Promise.all([1, 2].map(async () => (await browser.newContext()).newPage()));
  await Promise.all(
    pages.map(async (p, i) => {
      await p.goto("/salons/nine-chairs");
      await p.getByRole("link", { name: "Book Skin fade" }).click();
      await lastDay(p);
      await p.getByRole("group", { name: /Start times/ }).getByRole("button").nth(2).click();
      await p.getByRole("button", { name: "Continue" }).click();
      await signIn(p, fresh(`race${i}`));
      await p.getByLabel("Full name").fill(`Race ${i}`);
    }),
  );
  await Promise.all(pages.map((p) => p.getByRole("button", { name: "Book it" }).click()));
  const results = await Promise.all(pages.map((p) => p.getByText(/Booked, reference|just took that time/).first().textContent()));
  expect(results.filter((r) => r!.startsWith("Booked"))).toHaveLength(1);
  expect(results.filter((r) => r!.includes("just took"))).toHaveLength(1);
});

test("search answers to the window @phone", async ({ page }) => {
  await page.goto("/find?service=Skin+fade");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("room for you");
  const late = page.getByLabel("Latest you can finish");
  await late.fill("840");
  await expect(late).toHaveValue("840");
  await page.getByLabel("Service").selectOption("Gel manicure");
  await page.waitForURL(/Gel\+manicure/);
});

test("the desk books someone in, then sees them on the calendar", async ({ page }) => {
  await demo(page, /^Ama/);
  await expect(page.getByText("Chair time filled")).toBeVisible();
  await page.goto("/panel/calendar?view=week");
  await page.getByRole("link", { name: "Later" }).click();
  await page.getByRole("link", { name: /^Thu/ }).click();
  await page.getByRole("link", { name: "New booking" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Walk In");
  await page.getByLabel(/^Beard trim/).check();
  await page.getByRole("group", { name: /Start times/ }).first().getByRole("button").first().click();
  await page.getByRole("button", { name: "Book them in" }).click();
  const visit = page.getByRole("region", { name: "Selected visit" });
  await expect(visit.getByRole("heading", { name: "Walk In" })).toBeVisible();
  await visit.getByRole("button", { name: "Check in" }).click();
  await expect(visit.getByText("In the chair")).toBeVisible();
});

test("a salon signs up, sets up and goes live", async ({ browser }) => {
  const owner = await (await browser.newContext()).newPage();
  await owner.goto("/list-your-salon");
  await owner.getByRole("link", { name: "Sign in or create an account" }).click();
  await signIn(owner, fresh("owner"));
  const name = `Test Salon ${Date.now()}`;
  await owner.getByLabel("Salon name").fill(name);
  await owner.getByLabel("Your name").fill("Olive Owner");
  await owner.getByLabel("Address").fill("1 Test Street");
  await owner.getByLabel(/^Area/).fill("Testville");
  await owner.getByLabel("Hair").check();
  await owner.getByRole("button", { name: "Send for approval" }).click();
  await expect(owner.getByText("waiting for approval")).toBeVisible();

  await owner.goto("/panel/services");
  await owner.getByLabel(/^Name/).fill("Cut and finish");
  await owner.getByLabel(/^Price/).fill("40");
  await owner.getByRole("button", { name: "Add service", exact: true }).click();
  await owner.waitForURL(/id=/);
  await owner.goto("/panel/team/new");
  await owner.getByLabel("Name", { exact: true }).fill("Olive Owner");
  await owner.getByRole("button", { name: "Add to the team" }).click();
  await expect(owner.getByRole("link", { name: /^Olive Owner/ })).toBeVisible();

  const admin = await (await browser.newContext()).newPage();
  await demo(admin, /^Rana/);
  await admin.goto(`/admin/salons?q=${encodeURIComponent(name)}`);
  await admin.getByRole("button", { name: "Approve salon" }).click();
  await expect(admin.getByRole("link", { name: "See their page" })).toBeVisible();
  await admin.getByRole("link", { name: "See their page" }).click();
  await expect(admin.getByRole("heading", { name, level: 1 })).toBeVisible();
});

test("panels are closed to everyone else", async ({ page }) => {
  await page.goto("/admin/customers");
  await expect(page).toHaveURL(/sign-in/);
  await demo(page, /^Maya/);
  for (const path of ["/admin", "/admin/customers", "/admin/payments/download?month=2026-01"]) {
    await page.goto(path);
    await expect(page).not.toHaveURL(/admin/);
  }
  await page.goto("/panel/clients");
  await expect(page).toHaveURL(/list-your-salon/);
  await page.goto("/sign-in?next=//evil.example");
  await expect(page).toHaveURL(/\/find/);
});
