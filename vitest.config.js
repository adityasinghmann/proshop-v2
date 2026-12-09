import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['backend/**/*.test.js'],
    environment: 'node',
    globalSetup: ['backend/tests/globalSetup.js'],
    setupFiles: ['backend/tests/setup.js'],
    testTimeout: 30000,
    hookTimeout: 60000,
    pool: 'forks',
  },
});
