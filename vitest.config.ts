import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          environment: 'node',
          include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
          exclude: ['apps/api/test/api.test.ts'],
        },
      },
      {
        // Needs the database of compose.yaml.
        test: {
          name: 'api',
          environment: 'node',
          include: ['apps/api/test/api.test.ts'],
          globalSetup: 'apps/api/test/database.ts',
        },
      },
      {
        // The recorded runs must give the same result in every engine we ship on.
        test: {
          name: 'browser',
          include: ['packages/core/test/goldenRuns.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright(),
            instances: [{ browser: 'chromium' }, { browser: 'webkit' }],
          },
        },
      },
    ],
  },
});
