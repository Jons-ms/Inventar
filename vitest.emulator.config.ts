import { defineConfig } from 'vitest/config';

/** Тести, яким потрібні емулятори Firebase: правила безпеки Firestore. */
export default defineConfig({
  test: {
    include: ['tests/rules/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 60000,
    fileParallelism: false,
  },
});
