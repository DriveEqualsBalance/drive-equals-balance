import { defineConfig, devices } from '@playwright/test'

const PORT = 3100

/**
 * Smoke, visual-regression and axe checks for the pages the design work touches.
 * Runs against a production build (`next build && next start`) on its own port, so it never
 * collides with a `next dev` server. API_ORIGIN points at a closed port: member pages then
 * render signed out, whatever the local Go API holds.
 *
 * Screenshots are per platform (system-ui renders differently on macOS and Linux), so a
 * baseline recorded on a Mac only gates runs on a Mac.
 */
export default defineConfig({
  testDir: './e2e',
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFileName}/{arg}-{projectName}-{platform}{ext}',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  expect: {
    // Absolute and tight: renders are deterministic here, and a ratio (0.5% of a full page is
    // ~30,000px) or even 100px missed a new 40px button whose icon changes ~50 pixels.
    toHaveScreenshot: { maxDiffPixels: 10, threshold: 0.02, animations: 'disabled', caret: 'hide' },
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } } },
    // 1024 sits on the breakpoints where section padding, root font size and gallery columns switch.
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/`,
    env: { API_ORIGIN: 'http://127.0.0.1:9' },
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
