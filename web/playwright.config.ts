import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against the local mock API (real Worker code, in-memory TEST sheet).
 * WebKit with iPhone emulation approximates Safari; it is not a substitute for a real
 * iPhone in standalone (home-screen) mode.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  use: { baseURL: "http://localhost:5173/wardrobe-hq/", trace: "retain-on-failure" },
  projects: [
    { name: "iphone-webkit", use: { ...devices["iPhone 13"] } },
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: [
    { command: "npx tsx ../scripts/mock-server.ts", url: "http://localhost:8787/health", reuseExistingServer: true, timeout: 30_000 },
    { command: "npx vite --mode mock --port 5173 --strictPort", url: "http://localhost:5173/wardrobe-hq/", reuseExistingServer: true, timeout: 30_000 },
  ],
});
