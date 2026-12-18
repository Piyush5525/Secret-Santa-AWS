import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        // Pure logic: fast, no database.
        test: {
          name: 'unit',
          include: ['packages/*/test/**/*.test.ts', 'services/*/test/unit/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        // API and data layer: needs DynamoDB Local, which the global setup starts if it is not running.
        test: {
          name: 'api',
          include: ['services/*/test/**/*.test.ts'],
          exclude: ['services/*/test/unit/**', '**/node_modules/**'],
          environment: 'node',
          globalSetup: ['services/api/test/globalSetup.ts'],
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['packages/core/src/**/*.ts'],
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 85 },
    },
  },
});
