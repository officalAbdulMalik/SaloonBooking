import { defineConfig, devices } from "@playwright/test";

const PORT = 3211;
// Runs the real production build on fresh sample data, kept apart from the database you develop with.
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  retries: 0,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }, { name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ }],
  webServer: [{ command: `node e2e/stand-in.mjs ${PORT + 1}`, port: PORT + 1, reuseExistingServer: false }, {
    command: `node -e "require('fs').rmSync('.data/e2e',{recursive:true,force:true})" && next start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    env: { DEMO_MODE: "1", LOCAL_DB_DIR: ".data/e2e", DATABASE_URL: "", SITE_URL: `http://localhost:${PORT}`, RESEND_API_KEY: "", STRIPE_SECRET_KEY: "sk_test_stand_in", STRIPE_URL: `http://localhost:${PORT + 1}`, GOOGLE_CLIENT_ID: "stand-in", GOOGLE_CLIENT_SECRET: "stand-in", GOOGLE_URL: `http://localhost:${PORT + 1}/google` },
  }],
});
