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
    // Firebase's own local stand-in, so no real accounts are made.
    command: "npx -y firebase-tools@16 emulators:start --only auth --project demo-saloon --config e2e/firebase.json",
    port: PORT + 2,
    timeout: 120_000,
    reuseExistingServer: false,
  }, {
    command: `node -e "require('fs').rmSync('.data/e2e',{recursive:true,force:true})" && next start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    env: { DEMO_MODE: "1", LOCAL_DB_DIR: ".data/e2e", DATABASE_URL: "", SITE_URL: `http://localhost:${PORT}`, RESEND_API_KEY: "", STRIPE_SECRET_KEY: "sk_test_stand_in", STRIPE_URL: `http://localhost:${PORT + 1}`, FIREBASE_PROJECT_ID: "demo-saloon", FIREBASE_API_KEY: "demo", FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${PORT + 2}` },
  }],
});
