import { expect, type Page } from "@playwright/test";

/** The newest link Firebase's stand-in would have emailed to someone. */
export async function mailed(page: Page, email: string): Promise<string> {
  let link: string | undefined;
  await expect(async () => {
    const res = await page.request.get("http://127.0.0.1:3213/emulator/v1/projects/demo-saloon/oobCodes");
    const { oobCodes } = (await res.json()) as { oobCodes: { email: string; oobLink: string }[] };
    link = oobCodes.filter((c) => c.email === email).at(-1)?.oobLink;
    expect(link).toBeTruthy();
  }).toPass({ timeout: 10_000 });
  return link!;
}
/** Makes an account the way a person does, and confirms the address. */
export async function signIn(page: Page, email: string) {
  await page.getByRole("button", { name: "New here? Create an account" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse 1");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByText(`We sent a link to ${email}`).waitFor();
  const link = await mailed(page, email);
  await page.request.get(link);
  await page.getByRole("button", { name: "I’ve opened the link" }).click();
}
export const fresh = (who: string) => `${who}.${Date.now()}${Math.floor(Math.random() * 1e4)}@example.com`;
export const demo = async (page: Page, who: RegExp) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: who }).click();
  await page.waitForURL((u) => !u.pathname.includes("sign-in"));
};
/** Opens the last day on the strip, which has the most room. */
export const lastDay = (page: Page) => page.getByRole("button", { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+$/ }).last().click();
