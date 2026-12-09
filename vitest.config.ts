import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The render tests import prototype components, which use the prototype's React.
// Alias every React entry point to that one copy so hooks never see two Reacts.
const proto = (p: string) => fileURLToPath(new URL(`./prototype/node_modules/${p}`, import.meta.url));

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  // prototype/src/api.ts's e2e upload seam is off in unit tests (vite.config.ts sets it per build)
  define: { __PMDS_E2E__: 'false' },
  resolve: {
    alias: [
      { find: /^react$/, replacement: proto('react') },
      { find: /^react\/(.*)$/, replacement: proto('react/$1') },
      { find: /^react-dom$/, replacement: proto('react-dom') },
      { find: /^react-dom\/(.*)$/, replacement: proto('react-dom/$1') },
    ],
  },
  test: {
    environment: 'node', // opt in per file with `// @vitest-environment jsdom`
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    // run testing-library through Vite so the React alias above applies to it too
    server: { deps: { inline: [/@testing-library\//] } },
  },
});
