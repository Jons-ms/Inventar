import { defineConfig } from 'vitest/config';

/** Тести, яким потрібні емулятори Firebase: правила безпеки та Cloud Functions. */
export default defineConfig({
  test: {
    include: ['tests/rules/**/*.test.ts', 'tests/functions/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 60000,
    fileParallelism: false,
  },
});
