import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Audit worker (tools/audit-worker.mjs, .github/workflows/audit-worker.yml): `vite preview` with
// AUDIT_API_ORIGIN=<deployed app> proxies /api there, so the ?audit= page fetches its pending story
// same-origin. Unset (CI, local), preview serves only the static build.
const auditApi = process.env.AUDIT_API_ORIGIN;

// Dev: /api goes to `vercel dev` (the one function api/router.ts, default http://localhost:3000;
// override with VITE_API_PROXY). Without vercel dev running, /api calls fail and the app falls
// back to its bundled stories. (The PDF pipeline used to run here as a Vite plugin calling
// `claude -p`; Task 24 moved it to the cloud job in server/pdf/job.ts.)
const devApi = process.env.VITE_API_PROXY || 'http://localhost:3000';

// https://vite.dev/config/
export default defineConfig({
  preview: auditApi ? { proxy: { '/api': { target: auditApi, changeOrigin: true, secure: true } } } : {},
  plugins: [react()],
  // shared/ (the zod Story contract) lives at the repo root, outside this Vite root.
  server: { watch: { ignored: ['**/.private/**'] }, proxy: { '/api': { target: devApi, changeOrigin: true } }, fs: { allow: ['..'] } },
  resolve: { dedupe: ['zod'] },
});
