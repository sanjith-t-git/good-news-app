import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const dbPort = 3101;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
    // Everyone here has seen the welcome tour. welcome.spec.ts starts without this.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${port}`, localStorage: [{ name: "goody.tour", value: "1" }] }] },
    // The full browser: the smaller one Playwright would pick refuses every notification. Set to "chrome"
    // to test with the installed Chrome instead.
    channel: process.env.E2E_CHANNEL || "chromium",
  },
  projects: [
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: `node tests/e2e/fake-db.mjs ${dbPort}`,
      url: `http://localhost:${dbPort}`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npm run build && npm run start -- --port ${port}`,
      url: `http://localhost:${port}`,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${dbPort}`,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test",
        NEXT_PUBLIC_CONTACT_EMAIL: "hello@example.com",
        NEXT_PUBLIC_HOUSE_SAMPLE: "1",
        NEXT_PUBLIC_GOOGLE_PAGE: `http://localhost:${dbPort}/google`,
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
