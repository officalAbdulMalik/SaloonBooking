import type { Page } from "@playwright/test";

/** Signs in the way a person does, reading the code that demo mode shows on screen. */
export async function signIn(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send my code" }).click();
  const code = await page.getByTestId("demo-code").textContent();
  await page.getByLabel("Your code").fill(code!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
export const fresh = (who: string) => `${who}.${Date.now()}${Math.floor(Math.random() * 1e4)}@example.com`;
export const demo = async (page: Page, who: RegExp) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: who }).click();
  await page.waitForURL((u) => !u.pathname.includes("sign-in"));
};
/** Opens the last day on the strip, which has the most room. */
export const lastDay = (page: Page) => page.getByRole("button", { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+$/ }).last().click();
