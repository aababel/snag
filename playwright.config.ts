import { defineConfig, devices } from '@playwright/test'

const PORT = 5173
// Locally use the installed Edge so no browser download is needed; CI installs
// Playwright's Chromium.
const channel = process.env.CI ? undefined : 'msedge'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel } },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    // Tests never talk to a real Supabase project: the app is pointed at a
    // placeholder address that the specs intercept. (Process variables win over
    // a developer's .env.local.)
    env: {
      VITE_SUPABASE_URL: 'https://snag-mock.example.test',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock_key_for_tests',
    },
  },
})
