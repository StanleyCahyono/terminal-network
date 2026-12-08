// Playwright configuration: one Chromium project against the static server. Traces only on failure retries.
const { defineConfig } = require('@playwright/test');
const PORT = +(process.env.PORT || 4173);
const local = process.env.PW_CHROMIUM || (require('fs').existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
module.exports = defineConfig({
  testDir: 'tests',
  timeout: 60000,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'on-first-retry', viewport: { width: 1500, height: 950 }, launchOptions: local ? { executablePath: local } : {} },
  webServer: { command: 'node tests/server.js', url: `http://localhost:${PORT}/login.html`, reuseExistingServer: !process.env.CI },
});
