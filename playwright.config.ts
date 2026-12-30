import { defineConfig } from '@playwright/test';

// CI sets this to `pr` in a pull request: the story snapshots then run in Chromium only (decision G21-b).
// Without it, so also on your machine and in the nightly run, everything runs in all three browsers.
const testIgnore = process.env.VISUAL_SCOPE === 'pr' ? ['**/stories.spec.ts'] : [];

export default defineConfig({
  testDir: 'tests/visual',
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}-{projectName}{ext}',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // One second chance in CI, like the bun tests (decision G21-e). Playwright lists a test that needed it as flaky.
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:6006',
  },
  // The Q21 floor browsers: Chrome, Firefox and Safari (WebKit).
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' }, testIgnore },
    { name: 'webkit', use: { browserName: 'webkit' }, testIgnore },
  ],
  webServer: {
    command: 'vite preview --outDir storybook-static --port 6006 --strictPort',
    url: 'http://localhost:6006',
    reuseExistingServer: !process.env.CI,
  },
});
