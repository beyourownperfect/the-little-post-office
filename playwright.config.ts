import { defineConfig } from '@playwright/test';

const LOCAL = 'http://127.0.0.1:4173';
const CLOUD = 'http://127.0.0.1:4174';

const devServer = (url: string, env: Record<string, string>) => ({
  command: `npx vite --port ${new URL(url).port} --host 127.0.0.1 --strictPort`,
  url,
  env,
  reuseExistingServer: false,
});

/**
 * Two copies of the app: one that keeps letters in the browser, and one that believes it has a
 * cloud service, whose answers each test makes up. Neither can touch the real service.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  // The 3D desk is drawn without a graphics card here, so it is slow and only a few can run at once
  timeout: 180_000,
  expect: { timeout: 30_000 },
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  use: {
    viewport: { width: 390, height: 844 },
    trace: 'retain-on-failure',
    // Set this to use a Chromium that is already installed
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--enable-unsafe-swiftshader'],
    },
  },
  projects: [
    { name: 'journey', testMatch: 'journey.spec.ts', use: { baseURL: LOCAL } },
    { name: 'faults', testMatch: 'faults.spec.ts', use: { baseURL: CLOUD } },
  ],
  webServer: [
    devServer(LOCAL, { VITE_STORAGE_MODE: 'local' }),
    devServer(CLOUD, {
      VITE_STORAGE_MODE: 'supabase',
      VITE_SUPABASE_URL: 'https://post-office.invalid',
      VITE_SUPABASE_ANON_KEY: 'test',
    }),
  ],
});
