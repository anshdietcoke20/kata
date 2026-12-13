import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'], // runs before every test file
    testTimeout: 20000, // bcrypt cost 12 + DB calls can take a moment
    hookTimeout: 60000, // first run downloads the MongoDB binary
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts', 'src/types/**'], // entry point needs a real DB; types have no code
      reporter: ['text', 'html'],
    },
  },
});
