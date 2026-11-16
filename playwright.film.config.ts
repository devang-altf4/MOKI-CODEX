import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

// The homepage film only exists in the production build (scripts/publish-engine.mjs copies site/
// over dist/index.html), so these tests build and preview it instead of using the dev server.
const localChrome = process.env.PLAYWRIGHT_CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '');

export default defineConfig({
  testDir: './tests-film',
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 15000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4175',
    viewport: { width: 1440, height: 900 },
    launchOptions: localChrome && existsSync(localChrome) ? { executablePath: localChrome } : {},
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: { command: 'npm run build && npx vite preview --host 127.0.0.1 --port 4175 --strictPort', url: 'http://127.0.0.1:4175', reuseExistingServer: false, timeout: 240000 },
});
