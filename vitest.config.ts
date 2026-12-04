import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// chromium, firefox or webkit
const browser = (process.env.TEST_BROWSER ?? 'chromium') as 'chromium' | 'firefox' | 'webkit';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    testTimeout: 8000,
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      screenshotFailures: false,
      viewport: { width: 1280, height: 720 },
      instances: [{ browser }],
    },
  },
});
