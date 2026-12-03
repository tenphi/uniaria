import { uniCommands } from '@uniaria/testing/commands';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// The judges, run against what an agent wrote in `runs/<task>/`. Not part
// of the repository's test run: the runs exist only after `pnpm eval`.
export default defineConfig({
  // Vite's client conditions, after the workspace's source condition.
  resolve: {
    conditions: [
      'uniaria-source',
      'module',
      'browser',
      'development|production',
    ],
  },
  test: {
    include: ['tasks/*/judge.browser.test.{ts,tsx}'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      commands: uniCommands,
      instances: [{ browser: 'chromium' }],
    },
  },
});
