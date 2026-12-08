import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node', // opt in per file with `// @vitest-environment jsdom`
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
});
